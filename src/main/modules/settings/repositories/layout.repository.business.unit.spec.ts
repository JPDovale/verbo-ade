import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { Entry } from '../../../shared/providers/documents/documents.provider';
import { LayoutRepository } from './layout.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-layout-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function settings(text: string): LayoutRepository {
  const dir = root();
  writeFileSync(join(dir, 'imago.yaml'), text);
  return new LayoutRepository(new FsAdapter(dir));
}

const unreadable: AppError = { code: 'unreadable', message: 'Sem acesso à pasta.' };

/** Uma pasta que não aceita escrita. */
class ReadOnlyAdapter extends FsAdapter {
  override writeData(_path: string, _data: unknown): Result<string, AppError> {
    return fail(unreadable);
  }
}

/** Uma pasta que não se deixa listar. */
class UnlistableAdapter extends FsAdapter {
  override list(_folder: string): Result<readonly Entry[], AppError> {
    return fail(unreadable);
  }
}

describe('LayoutRepository', () => {
  test('[STLAYR-BUS-U01] reads the settings of imago.yaml', () => {
    expect(settings('version: 1\n').settings()).toStrictEqual({ ok: true, value: { version: 1 } });
  });

  test('[STLAYR-BUS-U02] without imago.yaml the settings are the defaults', () => {
    expect(new LayoutRepository(new FsAdapter(root())).settings()).toStrictEqual({
      ok: true,
      value: { version: 1 },
    });
  });

  test('[STLAYR-BUS-U03] an imago.yaml that is not YAML fails as it is', () => {
    expect(settings('version: [').settings()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'imago.yaml não é um yaml válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 1, column 11:\n\nversion: [\n          ^\n',
      },
    });
  });

  test('[STLAYR-BUS-U04] an imago.yaml outside the schema names every problem', () => {
    expect(settings('version: 2\ntheme: dark\n').settings()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message:
          'imago.yaml: version: Invalid input: expected 1; (raiz): Unrecognized key: "theme"',
      },
    });
  });

  test('[STLAYR-BUS-U05] the known entries, git included, are not strays', () => {
    const dir = root();
    writeFileSync(join(dir, 'imago.yaml'), 'version: 1\n');
    writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, '.git'));
    expect(new LayoutRepository(new FsAdapter(dir)).strays()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[STLAYR-BUS-U06] unknown entries and known names of the wrong kind are strays', () => {
    const dir = root();
    mkdirSync(join(dir, 'imago.yaml'));
    writeFileSync(join(dir, 'agents'), '');
    writeFileSync(join(dir, '.git'), '');
    mkdirSync(join(dir, '.gitignore'));
    writeFileSync(join(dir, 'notes.md'), '');
    mkdirSync(join(dir, 'cache'));
    expect(new LayoutRepository(new FsAdapter(dir)).strays()).toStrictEqual({
      ok: true,
      value: ['.git', '.gitignore', 'agents', 'cache', 'imago.yaml', 'notes.md'],
    });
  });

  test('[STLAYR-BUS-U07] a folder that cannot be listed fails the search', () => {
    expect(new LayoutRepository(new UnlistableAdapter(root())).strays()).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });

  test('[STLAYR-BUS-U08] reads the appearance of imago.yaml', () => {
    expect(settings('version: 1\nappearance:\n  theme: escuro\n').settings()).toStrictEqual({
      ok: true,
      value: { version: 1, appearance: { theme: 'escuro' } },
    });
  });

  test('[STLAYR-BUS-U09] saves the whole imago.yaml and answers what it saved', () => {
    const dir = root();
    writeFileSync(join(dir, 'imago.yaml'), 'version: 1\n');
    const saved = { version: 1, appearance: { theme: 'claro' } } as const;
    expect(new LayoutRepository(new FsAdapter(dir)).save(saved)).toStrictEqual({
      ok: true,
      value: saved,
    });
    expect(readFileSync(join(dir, 'imago.yaml'), 'utf8')).toBe(
      'version: 1\nappearance:\n  theme: claro\n',
    );
  });

  test('[STLAYR-BUS-U10] a folder that cannot be written fails the save', () => {
    expect(new LayoutRepository(new ReadOnlyAdapter(root())).save({ version: 1 })).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });
});
