import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { LanguageHandler } from './language.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-language-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): LanguageHandler {
  return new LanguageHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('LanguageHandler (validation)', () => {
  test('[SELANH-VAL-U01] refuses a language the app does not have', async () => {
    expect(await dispatch(handler(root()), { language: 'es' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'language: Invalid option: expected one of "en"|"pt"',
      },
    });
  });

  test('[SELANH-VAL-U02] refuses an input without the language', async () => {
    expect(await dispatch(handler(root()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'language: Invalid option: expected one of "en"|"pt"',
      },
    });
  });

  test('[SELANH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { language: 'pt', save: false })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "save"' },
    });
  });
});
