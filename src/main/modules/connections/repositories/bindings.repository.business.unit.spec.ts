import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { BindingsRepository } from './bindings.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-bindings-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const BINDINGS = 'version: 1\nagents:\n  reviewer: work\n  writer: home\n  tester: work\n';

function bindings(text: string): { dir: string; repository: BindingsRepository } {
  const dir = root();
  writeFileSync(join(dir, 'bindings.yaml'), text);
  return { dir, repository: new BindingsRepository(new FsAdapter(dir)) };
}

function saved(dir: string): string {
  return readFileSync(join(dir, 'bindings.yaml'), 'utf8');
}

const refused: AppError = { code: 'read-only', message: 'Pasta só de leitura.' };

/** Uma pasta em que nada se escreve. */
class ReadOnlyAdapter extends FsAdapter {
  override writeData(_path: string): Result<string, AppError> {
    return fail(refused);
  }
}

const INVALID = {
  ok: false,
  error: {
    code: 'invalid-bindings',
    message: 'bindings.yaml: agents.Reviewer: Invalid key in record',
  },
} as const;

describe('BindingsRepository', () => {
  test('[CNBINR-BUS-U01] reads which connection each agent uses', () => {
    expect(bindings(BINDINGS).repository.all()).toStrictEqual({
      ok: true,
      value: { reviewer: 'work', writer: 'home', tester: 'work' },
    });
  });

  test('[CNBINR-BUS-U02] without the file no agent is bound', () => {
    expect(new BindingsRepository(new FsAdapter(root())).all()).toStrictEqual({
      ok: true,
      value: {},
    });
  });

  test('[CNBINR-BUS-U03] a file that is not YAML fails as it is', () => {
    expect(bindings('agents: [').repository.all()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'bindings.yaml não é um yaml válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 1, column 10:\n\nagents: [\n         ^\n',
      },
    });
  });

  test('[CNBINR-BUS-U04] a file outside the schema names every problem', () => {
    expect(bindings('version: 1\nagents:\n  Reviewer: work\n').repository.all()).toStrictEqual(
      INVALID,
    );
    expect(bindings('agents:\n  reviewer: 3\n').repository.all()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-bindings',
        message:
          'bindings.yaml: version: Invalid input: expected 1; agents.reviewer: Invalid input: expected string, received number',
      },
    });
  });

  test('[CNBINR-BUS-U05] binds an agent to a connection, keeping the others', () => {
    const { dir, repository } = bindings(BINDINGS);
    expect(repository.bind('coder', 'home')).toStrictEqual({
      ok: true,
      value: { reviewer: 'work', writer: 'home', tester: 'work', coder: 'home' },
    });
    expect(saved(dir)).toBe(`${BINDINGS}  coder: home\n`);
  });

  test('[CNBINR-BUS-U06] binding a bound agent again replaces its connection', () => {
    const { dir, repository } = bindings(BINDINGS);
    expect(repository.bind('reviewer', 'home')).toStrictEqual({
      ok: true,
      value: { writer: 'home', tester: 'work', reviewer: 'home' },
    });
    expect(saved(dir)).toBe(
      'version: 1\nagents:\n  writer: home\n  tester: work\n  reviewer: home\n',
    );
  });

  test('[CNBINR-BUS-U07] the first binding creates the file', () => {
    const dir = root();
    expect(new BindingsRepository(new FsAdapter(dir)).bind('reviewer', 'work')).toStrictEqual({
      ok: true,
      value: { reviewer: 'work' },
    });
    expect(saved(dir)).toBe('version: 1\nagents:\n  reviewer: work\n');
  });

  test('[CNBINR-BUS-U08] unbinds an agent with null', () => {
    const { dir, repository } = bindings(BINDINGS);
    expect(repository.bind('writer', null)).toStrictEqual({
      ok: true,
      value: { reviewer: 'work', tester: 'work' },
    });
    expect(saved(dir)).toBe('version: 1\nagents:\n  reviewer: work\n  tester: work\n');
  });

  test('[CNBINR-BUS-U09] binds nothing in an invalid file', () => {
    const { dir, repository } = bindings('version: 1\nagents:\n  Reviewer: work\n');
    expect(repository.bind('writer', 'home')).toStrictEqual(INVALID);
    expect(saved(dir)).toBe('version: 1\nagents:\n  Reviewer: work\n');
  });

  test('[CNBINR-BUS-U10] releases every agent bound to a removed connection', () => {
    const { dir, repository } = bindings(BINDINGS);
    expect(repository.release('work')).toStrictEqual({ ok: true, value: { writer: 'home' } });
    expect(saved(dir)).toBe('version: 1\nagents:\n  writer: home\n');
  });

  test('[CNBINR-BUS-U11] releases nothing in an invalid file', () => {
    const { dir, repository } = bindings('version: 1\nagents:\n  Reviewer: work\n');
    expect(repository.release('work')).toStrictEqual(INVALID);
    expect(saved(dir)).toBe('version: 1\nagents:\n  Reviewer: work\n');
  });

  test('[CNBINR-BUS-U12] a write the disk refuses fails the same way', () => {
    const repository = new BindingsRepository(new ReadOnlyAdapter(root()));
    expect(repository.bind('reviewer', 'work')).toStrictEqual({ ok: false, error: refused });
    expect(repository.release('work')).toStrictEqual({ ok: false, error: refused });
  });
});
