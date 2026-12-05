import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { ThemeHandler } from './theme.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-theme-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): ThemeHandler {
  return new ThemeHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('ThemeHandler (validation)', () => {
  test('[SETHMH-VAL-U01] refuses a theme that is not kebab-case', async () => {
    expect(await dispatch(handler(root()), { theme: 'Alto Contraste' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'theme: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[SETHMH-VAL-U02] refuses an input without the theme', async () => {
    expect(await dispatch(handler(root()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'theme: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[SETHMH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { theme: 'escuro', save: false })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "save"' },
    });
  });
});
