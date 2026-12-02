import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordsRepository } from './records.repository';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-records-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function sandbox(id: string, port: number): SandboxRecord {
  return {
    id,
    project: '/repos/loja',
    name: `Sandbox ${id}`,
    path: `/sandboxes/${id}`,
    from: 'main',
    branch: id,
    ports: { PORT: port },
    open: 'PORT',
    prepared: false,
    created: '2026-11-26T12:00:00.000Z',
  };
}

describe('RecordsRepository', () => {
  test('[RECORD-BUS-U01] without sandboxes.yaml there are no sandboxes', () => {
    const records = new RecordsRepository(new FsAdapter(folder()));
    expect(records.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[RECORD-BUS-U02] put appends new sandboxes at the end and replaces the one with the same id', () => {
    const secret = folder();
    const records = new RecordsRepository(new FsAdapter(secret));
    expect(records.put(sandbox('a', 20000))).toStrictEqual({
      ok: true,
      value: sandbox('a', 20000),
    });
    records.put(sandbox('b', 20001));
    expect(records.put(sandbox('a', 20005))).toStrictEqual({
      ok: true,
      value: sandbox('a', 20005),
    });
    expect(records.all()).toStrictEqual({
      ok: true,
      value: [sandbox('a', 20005), sandbox('b', 20001)],
    });
    expect(readFileSync(join(secret, 'sandboxes.yaml'), 'utf8').startsWith('version: 1\n')).toBe(
      true,
    );
  });

  test('[RECORD-BUS-U03] get finds a sandbox by id, and refuses an unknown one', () => {
    const records = new RecordsRepository(new FsAdapter(folder()));
    records.put(sandbox('a', 20000));
    expect(records.get('a')).toStrictEqual({ ok: true, value: sandbox('a', 20000) });
    expect(records.get('zz')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'O sandbox zz não existe.' },
    });
  });

  test('[RECORD-BUS-U04] remove drops only the sandbox with that id', () => {
    const records = new RecordsRepository(new FsAdapter(folder()));
    records.put(sandbox('a', 20000));
    records.put(sandbox('b', 20001));
    expect(records.remove('a')).toStrictEqual({ ok: true, value: 'a' });
    expect(records.all()).toStrictEqual({ ok: true, value: [sandbox('b', 20001)] });
  });

  test('[RECORD-BUS-U05] a sandboxes.yaml out of the schema is refused with the problems', () => {
    const secret = folder();
    writeFileSync(join(secret, 'sandboxes.yaml'), 'version: 2\nsandboxes: []\n');
    const records = new RecordsRepository(new FsAdapter(secret));
    const all = {
      ok: false,
      error: {
        code: 'invalid-sandboxes',
        message: 'sandboxes.yaml: version: Invalid input: expected 1',
      },
    } as const;
    expect(records.all()).toStrictEqual(all);
    expect(records.get('a')).toStrictEqual(all);
    expect(records.put(sandbox('a', 20000))).toStrictEqual(all);
    expect(records.remove('a')).toStrictEqual(all);
    expect(readFileSync(join(secret, 'sandboxes.yaml'), 'utf8')).toBe(
      'version: 2\nsandboxes: []\n',
    );
  });

  test('[RECORD-BUS-U06] a file that cannot be read or written passes the error on', () => {
    const error = { code: 'io-failed', message: 'sandboxes.yaml: sem permissão' };
    const records = new RecordsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'sandboxes.yaml': error }),
    );
    expect(records.all()).toStrictEqual({ ok: false, error });
    expect(records.put(sandbox('a', 20000))).toStrictEqual({ ok: false, error });
    expect(records.remove('a')).toStrictEqual({ ok: false, error });
  });

  test('[RECORD-BUS-U07] the limit of a project is saved beside the sandboxes, and null takes it out', () => {
    const records = new RecordsRepository(new FsAdapter(folder()));
    expect(records.limit('/repos/loja')).toStrictEqual({ ok: true, value: null });
    records.put(sandbox('a', 20000));
    expect(records.setLimit('/repos/loja', 2)).toStrictEqual({ ok: true, value: 2 });
    records.put(sandbox('b', 20001));
    expect(records.limit('/repos/loja')).toStrictEqual({ ok: true, value: 2 });
    expect(records.limits()).toStrictEqual({ ok: true, value: { '/repos/loja': 2 } });
    expect(records.all()).toStrictEqual({
      ok: true,
      value: [sandbox('a', 20000), sandbox('b', 20001)],
    });
    expect(records.setLimit('/repos/loja', null)).toStrictEqual({ ok: true, value: null });
    expect(records.limits()).toStrictEqual({ ok: true, value: {} });
  });
});
