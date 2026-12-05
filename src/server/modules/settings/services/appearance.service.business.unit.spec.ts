import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from './appearance.service';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-appearance-'));
  roots.push(dir);
  return dir;
}

/** Uma pasta de configuração com o `config/appearance.yaml` dado. */
function configured(text: string): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/appearance.yaml'), text);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const locked: AppError = { code: 'unwritable', message: 'Sem permissão para gravar.' };

/** Uma pasta que se deixa ler, mas não aceita escrita. */
class ReadOnlyAdapter extends FsAdapter {
  override writeData(_path: string, _data: unknown): Result<string, AppError> {
    return fail(locked);
  }
}

function service(dir: string): AppearanceService {
  return new AppearanceService(new LayoutRepository(new FsAdapter(dir)));
}

/** O service numa pasta que não aceita escrita. */
function readOnly(dir: string): AppearanceService {
  return new AppearanceService(new LayoutRepository(new ReadOnlyAdapter(dir)));
}

function saved(dir: string): string {
  return readFileSync(join(dir, 'config/appearance.yaml'), 'utf8');
}

const broken = {
  ok: false,
  error: {
    code: 'invalid-settings',
    message: 'config/appearance.yaml: version: Invalid input: expected 1',
  },
};

describe('AppearanceService', () => {
  test('[SEAPPS-BUS-U01] answers the appearance saved in config/appearance.yaml', () => {
    expect(service(configured('version: 1\ntheme: escuro\n')).execute()).toStrictEqual({
      ok: true,
      value: { theme: 'escuro' },
    });
  });

  test('[SEAPPS-BUS-U02] without an appearance saved, the default one', () => {
    expect(service(configured('version: 1\n')).execute()).toStrictEqual({ ok: true, value: {} });
    expect(service(root()).execute()).toStrictEqual({ ok: true, value: {} });
  });

  test('[SEAPPS-BUS-U03] an invalid config/appearance.yaml is the failure', () => {
    expect(service(configured('version: 1\ntheme: Escuro\n')).execute()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message:
          'config/appearance.yaml: theme: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[SEAPPS-BUS-U04] changes the theme in config/appearance.yaml and answers the new appearance', () => {
    const dir = configured('version: 1\ntheme: claro\n');
    expect(service(dir).execute({ theme: 'escuro' })).toStrictEqual({
      ok: true,
      value: { theme: 'escuro' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: escuro\n');
  });

  test('[SEAPPS-BUS-U05] without config/appearance.yaml, a change creates it with the default settings and the change', () => {
    const dir = root();
    expect(service(dir).execute({ theme: 'sepia' })).toStrictEqual({
      ok: true,
      value: { theme: 'sepia' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: sepia\n');
  });

  test('[SEAPPS-BUS-U06] changes the icon pack keeping the rest of the appearance, and null goes back to the default', () => {
    const dir = configured('version: 1\ntheme: nord\n');
    expect(service(dir).execute({ icons: 'pixel' })).toStrictEqual({
      ok: true,
      value: { theme: 'nord', icons: 'pixel' },
    });
    expect(service(dir).execute({ icons: null })).toStrictEqual({
      ok: true,
      value: { theme: 'nord' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: nord\n');
  });

  test('[SEAPPS-BUS-U07] changes the font keeping the theme, and null takes it out of config/appearance.yaml', () => {
    const dir = configured('version: 1\ntheme: claro\nfont: Inter\n');
    expect(service(dir).execute({ font: 'Fira Sans' })).toStrictEqual({
      ok: true,
      value: { theme: 'claro', font: 'Fira Sans' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: claro\nfont: Fira Sans\n');
    expect(service(dir).execute({ font: null })).toStrictEqual({
      ok: true,
      value: { theme: 'claro' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: claro\n');
  });

  test('[SEAPPS-BUS-U08] changes the language keeping the theme, and answers the new appearance', () => {
    const dir = configured('version: 1\ntheme: claro\nlanguage: en\n');
    expect(service(dir).execute({ language: 'pt' })).toStrictEqual({
      ok: true,
      value: { theme: 'claro', language: 'pt' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: claro\nlanguage: pt\n');
  });

  test('[SEAPPS-BUS-U09] a change over an invalid config/appearance.yaml is the failure, and the file stays as it was', () => {
    const dir = configured('version: 0\n');
    expect(service(dir).execute({ theme: 'escuro' })).toStrictEqual(broken);
    expect(service(dir).execute({ icons: 'pixel' })).toStrictEqual(broken);
    expect(service(dir).execute({ font: 'Fira Sans' })).toStrictEqual(broken);
    expect(service(dir).execute({ language: 'pt' })).toStrictEqual(broken);
    expect(saved(dir)).toBe('version: 0\n');
  });

  test('[SEAPPS-BUS-U10] a change in a folder that cannot be written is the failure', () => {
    const dir = configured('version: 1\n');
    expect(readOnly(dir).execute({ theme: 'escuro' })).toStrictEqual({ ok: false, error: locked });
    expect(readOnly(dir).execute({ font: 'Fira Sans' })).toStrictEqual({
      ok: false,
      error: locked,
    });
    expect(readOnly(dir).execute({ language: 'pt' })).toStrictEqual({ ok: false, error: locked });
    expect(saved(dir)).toBe('version: 1\n');
  });
});
