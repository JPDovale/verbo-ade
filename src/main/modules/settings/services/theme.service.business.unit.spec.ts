import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { ThemeService } from './theme.service';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-theme-'));
  roots.push(dir);
  return dir;
}

/** Uma pasta de configuração com o `imago.yaml` dado. */
function configured(text: string): string {
  const dir = root();
  writeFileSync(join(dir, 'imago.yaml'), text);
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

function service(dir: string): ThemeService {
  return new ThemeService(new LayoutRepository(new FsAdapter(dir)));
}

function saved(dir: string): string {
  return readFileSync(join(dir, 'imago.yaml'), 'utf8');
}

describe('ThemeService', () => {
  test('[SETHMS-BUS-U01] changes the theme in imago.yaml and answers the new appearance', () => {
    const dir = configured('version: 1\nappearance:\n  theme: claro\n');
    expect(service(dir).execute('escuro')).toStrictEqual({ ok: true, value: { theme: 'escuro' } });
    expect(saved(dir)).toBe('version: 1\nappearance:\n  theme: escuro\n');
  });

  test('[SETHMS-BUS-U02] without imago.yaml, creates it with the default settings and the theme', () => {
    const dir = root();
    expect(service(dir).execute('sepia')).toStrictEqual({ ok: true, value: { theme: 'sepia' } });
    expect(saved(dir)).toBe('version: 1\nappearance:\n  theme: sepia\n');
  });

  test('[SETHMS-BUS-U03] an invalid imago.yaml is the failure, and stays as it was', () => {
    const dir = configured('version: 2\n');
    expect(service(dir).execute('escuro')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'imago.yaml: version: Invalid input: expected 1',
      },
    });
    expect(saved(dir)).toBe('version: 2\n');
  });

  test('[SETHMS-BUS-U04] a folder that cannot be written is the failure', () => {
    const dir = configured('version: 1\n');
    const theme = new ThemeService(new LayoutRepository(new ReadOnlyAdapter(dir)));
    expect(theme.execute('escuro')).toStrictEqual({ ok: false, error: locked });
    expect(saved(dir)).toBe('version: 1\n');
  });
});
