import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { LanguageService } from './language.service';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-language-'));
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

function service(dir: string): LanguageService {
  return new LanguageService(new LayoutRepository(new FsAdapter(dir)));
}

function saved(dir: string): string {
  return readFileSync(join(dir, 'config/appearance.yaml'), 'utf8');
}

describe('LanguageService', () => {
  test('[SELANS-BUS-U01] changes the language in config/appearance.yaml, keeping the theme, and answers the new appearance', () => {
    const dir = configured('version: 1\ntheme: claro\nlanguage: en\n');
    expect(service(dir).execute('pt')).toStrictEqual({
      ok: true,
      value: { theme: 'claro', language: 'pt' },
    });
    expect(saved(dir)).toBe('version: 1\ntheme: claro\nlanguage: pt\n');
  });

  test('[SELANS-BUS-U02] without config/appearance.yaml, creates it with the default settings and the language', () => {
    const dir = root();
    expect(service(dir).execute('pt')).toStrictEqual({ ok: true, value: { language: 'pt' } });
    expect(saved(dir)).toBe('version: 1\nlanguage: pt\n');
  });

  test('[SELANS-BUS-U03] an invalid config/appearance.yaml is the failure, and stays as it was', () => {
    const dir = configured('version: 2\n');
    expect(service(dir).execute('pt')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: version: Invalid input: expected 1',
      },
    });
    expect(saved(dir)).toBe('version: 2\n');
  });

  test('[SELANS-BUS-U04] a folder that cannot be written is the failure', () => {
    const dir = configured('version: 1\n');
    const language = new LanguageService(new LayoutRepository(new ReadOnlyAdapter(dir)));
    expect(language.execute('pt')).toStrictEqual({ ok: false, error: locked });
    expect(saved(dir)).toBe('version: 1\n');
  });
});
