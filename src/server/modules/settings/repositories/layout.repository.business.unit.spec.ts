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
  const dir = mkdtempSync(join(tmpdir(), 'verbo-layout-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de configuração com o `config/appearance.yaml` dado. */
function configured(text: string): LayoutRepository {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/appearance.yaml'), text);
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
  test('[STLAYR-BUS-U01] reads config/appearance.yaml without the version', () => {
    expect(configured('version: 1\n').appearance()).toStrictEqual({ ok: true, value: {} });
  });

  test('[STLAYR-BUS-U02] without config/appearance.yaml the appearance is the default', () => {
    expect(new LayoutRepository(new FsAdapter(root())).appearance()).toStrictEqual({
      ok: true,
      value: {},
    });
  });

  test('[STLAYR-BUS-U03] a config/appearance.yaml that is not YAML fails as it is', () => {
    expect(configured('version: [').appearance()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-format',
        message:
          'config/appearance.yaml não é um yaml válido: Flow sequence in block collection must be sufficiently indented and end with a ] at line 1, column 11:\n\nversion: [\n          ^\n',
      },
    });
  });

  test('[STLAYR-BUS-U04] a config/appearance.yaml outside the schema names the problems, ignoring what a newer version adds', () => {
    expect(configured('version: 2\nlanguage: es\ncolor: red\n').appearance()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: language: Invalid option: expected one of "en"|"pt"',
      },
    });
  });

  test('[STLAYR-BUS-U05] the known entries, git included, are not strays', () => {
    const dir = root();
    mkdirSync(join(dir, 'config'));
    writeFileSync(join(dir, 'config/appearance.yaml'), 'version: 1\n');
    writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
    mkdirSync(join(dir, 'agents'));
    mkdirSync(join(dir, '.git'));
    expect(new LayoutRepository(new FsAdapter(dir)).strays()).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[STLAYR-BUS-U06] unknown entries, the old verbo.yaml and known names of the wrong kind are strays', () => {
    const dir = root();
    writeFileSync(join(dir, 'config'), '');
    writeFileSync(join(dir, 'verbo.yaml'), 'version: 1\n');
    writeFileSync(join(dir, 'agents'), '');
    writeFileSync(join(dir, '.git'), '');
    mkdirSync(join(dir, '.gitignore'));
    writeFileSync(join(dir, 'notes.md'), '');
    mkdirSync(join(dir, 'cache'));
    expect(new LayoutRepository(new FsAdapter(dir)).strays()).toStrictEqual({
      ok: true,
      value: ['.git', '.gitignore', 'agents', 'cache', 'config', 'notes.md', 'verbo.yaml'],
    });
  });

  test('[STLAYR-BUS-U07] a folder that cannot be listed fails the search', () => {
    expect(new LayoutRepository(new UnlistableAdapter(root())).strays()).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });

  test('[STLAYR-BUS-U08] reads the theme, the font and the language of config/appearance.yaml', () => {
    expect(
      configured('version: 1\ntheme: escuro\nfont: Fira Sans\nlanguage: pt\n').appearance(),
    ).toStrictEqual({
      ok: true,
      value: { theme: 'escuro', font: 'Fira Sans', language: 'pt' },
    });
  });

  test('[STLAYR-BUS-U09] saves the whole config/appearance.yaml, creating config/, and answers what it saved', () => {
    const dir = root();
    const saved = { theme: 'claro', language: 'en' } as const;
    expect(new LayoutRepository(new FsAdapter(dir)).saveAppearance(saved)).toStrictEqual({
      ok: true,
      value: saved,
    });
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\ntheme: claro\nlanguage: en\n',
    );
  });

  test('[STLAYR-BUS-U10] a folder that cannot be written fails the save', () => {
    expect(new LayoutRepository(new ReadOnlyAdapter(root())).saveAppearance({})).toStrictEqual({
      ok: false,
      error: unreadable,
    });
  });

  test('[STLAYR-BUS-U12] icons/ (the icon packs of before) still belongs to the folder', () => {
    const dir = root();
    const repository = new LayoutRepository(new FsAdapter(dir));
    mkdirSync(join(dir, 'icons'));
    expect(repository.strays()).toStrictEqual({ ok: true, value: [] });
  });

  test('[STLAYR-BUS-U13] the wallpaper is the config/wallpaper.<extension> there is, typed by it; with none, null', () => {
    const dir = root();
    const repository = new LayoutRepository(new FsAdapter(dir));
    expect(repository.wallpaper()).toStrictEqual({ ok: true, value: null });
    mkdirSync(join(dir, 'config'));
    writeFileSync(join(dir, 'config/wallpaper.jpg'), Buffer.from('/9j/4AAQ', 'base64'));
    expect(repository.wallpaper()).toStrictEqual({
      ok: true,
      value: { mediaType: 'image/jpeg', data: '/9j/4AAQ' },
    });
  });

  test('[STLAYR-BUS-U14] saving a wallpaper replaces the one there was, of any type', () => {
    const dir = root();
    const repository = new LayoutRepository(new FsAdapter(dir));
    mkdirSync(join(dir, 'config'));
    writeFileSync(join(dir, 'config/wallpaper.jpg'), Buffer.from('/9j/4AAQ', 'base64'));
    expect(
      repository.saveWallpaper({ mediaType: 'image/png', data: 'iVBORw0KGgo=' }),
    ).toStrictEqual({ ok: true, value: { mediaType: 'image/png', data: 'iVBORw0KGgo=' } });
    expect(repository.wallpaper()).toStrictEqual({
      ok: true,
      value: { mediaType: 'image/png', data: 'iVBORw0KGgo=' },
    });
  });
});
