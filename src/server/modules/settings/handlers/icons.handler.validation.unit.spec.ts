import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { IconsHandler } from './icons.handler';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-icons-validation-'));
  roots.push(dir);
  mkdirSync(join(dir, 'config'));
  mkdirSync(join(dir, 'icons'));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(dir, path), text));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): IconsHandler {
  return new IconsHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('IconsHandler (validation)', () => {
  test('[ICON0-VAL-U01] refuses a pack id that is not kebab-case', async () => {
    expect(await dispatch(handler(folder()), { icons: '../fora' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'icons: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });
});
