import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { fail, ok, type Result } from './result';
import type { AppError } from './error';
import { storedFile } from './stored';

const NOTES_V2 = z.strictObject({
  version: z.literal(2),
  title: z.string(),
  tags: z.array(z.string()),
  owner: z.strictObject({ name: z.string() }),
});

/** A versão 0 não tinha `tags`; a 1 tinha `label` no lugar de `title`. */
const notes = storedFile(NOTES_V2, 2, {
  0: (data) => ({ ...data, tags: [] }),
  1: ({ label, ...data }) => ({ ...data, title: label }),
});

/** Um disco de mentira: cada caminho com os dados dele; o que falta não existe. */
function disk(
  files: Readonly<Record<string, unknown>>,
): (path: string) => Result<unknown, AppError> {
  const found = new Map(Object.entries(files).map(([path, data]) => [path, ok(data)] as const));
  return (path) => found.get(path) ?? fail({ code: 'not-found', message: `${path} não existe.` });
}

describe('storedFile', () => {
  test('[STORED-BUS-U01] a file of an old version goes through each migration up to the current one', () => {
    expect(notes.safeParse({ label: 'Ideias', owner: { name: 'Ana' } })).toStrictEqual({
      success: true,
      data: { version: 2, title: 'Ideias', tags: [], owner: { name: 'Ana' } },
    });
    expect(
      notes.safeParse({ version: 1, label: 'Ideias', tags: ['a'], owner: { name: 'Ana' } }),
    ).toStrictEqual({
      success: true,
      data: { version: 2, title: 'Ideias', tags: ['a'], owner: { name: 'Ana' } },
    });
  });

  test('[STORED-BUS-U02] a field this version does not know, even nested, is ignored instead of invalidating the file', () => {
    expect(
      notes.safeParse({
        version: 2,
        title: 'Ideias',
        tags: [],
        color: 'red',
        owner: { name: 'Ana', avatar: 'x.png' },
      }),
    ).toStrictEqual({
      success: true,
      data: { version: 2, title: 'Ideias', tags: [], owner: { name: 'Ana' } },
    });
  });

  test('[STORED-BUS-U03] a file of a newer version is read as the current one, without what it added', () => {
    expect(
      notes.safeParse({
        version: 3,
        title: 'Ideias',
        tags: [],
        pinned: true,
        owner: { name: 'A' },
      }),
    ).toStrictEqual({
      success: true,
      data: { version: 2, title: 'Ideias', tags: [], owner: { name: 'A' } },
    });
  });

  test('[STORED-BUS-U04] a real problem still invalidates the file, with only that problem', () => {
    const parsed = notes.safeParse({
      version: 2,
      title: 3,
      tags: [],
      extra: 1,
      owner: { name: 'A' },
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.path)).toStrictEqual([['title']]);
  });

  test('[STORED-BUS-U05] a version without a migration stays as it is, and the schema says so', () => {
    const only = storedFile(NOTES_V2, 2, { 1: (data) => ({ ...data }) });
    expect(
      storedFile(z.strictObject({ title: z.string() }), 2, {}).safeParse({ title: 'x' }),
    ).toStrictEqual({
      success: true,
      data: { title: 'x' },
    });
    expect(only.safeParse({ version: 0, title: 'x', tags: [], owner: { name: 'A' } }).success).toBe(
      false,
    );
    expect(only.safeParse('texto').success).toBe(false);
  });

  test('[STORED-BUS-U06] loading reads the file through the given reader and names the file in the error', () => {
    const read = disk({ 'notes.yaml': { version: 2, title: 1, tags: [], owner: { name: 'A' } } });
    expect(notes.load(read, 'notes.yaml', 'invalid-notes')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-notes',
        message: 'notes.yaml: title: Invalid input: expected string, received number',
      },
    });
    expect(notes.load(read, 'other.yaml', 'invalid-notes')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'other.yaml não existe.' },
    });
  });

  test('[STORED-BUS-U07] with a backup, the .bak copy is read when the main file is not valid', () => {
    const good = { version: 2, title: 'Boa', tags: [], owner: { name: 'A' } };
    const read = disk({ 'notes.yaml': { version: 2 }, 'notes.yaml.bak': good });
    expect(notes.load(read, 'notes.yaml', 'invalid-notes', true)).toStrictEqual({
      ok: true,
      value: good,
    });
    expect(notes.load(read, 'notes.yaml', 'invalid-notes').ok).toBe(false);
  });

  test('[STORED-BUS-U10] a file that could not be read is the error, even with a valid backup', () => {
    const good = { version: 2, title: 'Boa', tags: [], owner: { name: 'A' } };
    const denied = { code: 'io-failed', message: 'sem permissão' };
    const answers = new Map<string, Result<unknown, AppError>>([
      ['notes.yaml', fail(denied)],
      ['notes.yaml.bak', ok(good)],
    ]);
    const read = (path: string): Result<unknown, AppError> =>
      answers.get(path) ?? fail({ code: 'not-found', message: path });
    expect(notes.load(read, 'notes.yaml', 'invalid-notes', true)).toStrictEqual({
      ok: false,
      error: denied,
    });
  });

  test('[STORED-BUS-U08] without a valid backup, the error is the one of the main file', () => {
    const read = disk({
      'notes.yaml': { version: 2, title: 'x', tags: [] },
      'notes.yaml.bak': 'lixo',
    });
    expect(notes.load(read, 'notes.yaml', 'invalid-notes', true)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-notes',
        message: 'notes.yaml: owner: Invalid input: expected object, received undefined',
      },
    });
  });

  test('[STORED-BUS-U09] tolerant parsing returns the strict result when nothing is unknown', () => {
    expect(storedFile(z.strictObject({ a: z.number() }), 0, {}).safeParse({ a: 1 })).toStrictEqual({
      success: true,
      data: { a: 1 },
    });
    expect(
      storedFile(z.array(z.strictObject({ a: z.number() })), 0, {}).safeParse([{ a: 1, b: 2 }]),
    ).toStrictEqual({
      success: true,
      data: [{ a: 1 }],
    });
  });
});
