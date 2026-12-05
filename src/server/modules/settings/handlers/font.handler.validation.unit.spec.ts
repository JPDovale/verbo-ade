import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { FontHandler } from './font.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-font-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): FontHandler {
  return new FontHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('FontHandler (validation)', () => {
  test('[SEFONH-VAL-U01] refuses an empty font name', async () => {
    expect(await dispatch(handler(root()), { font: '  ' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'font: Too small: expected string to have >=1 characters',
      },
    });
  });

  test('[SEFONH-VAL-U02] refuses an input without the font', async () => {
    expect(await dispatch(handler(root()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'font: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[SEFONH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { font: 'Fira Sans', save: false })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "save"' },
    });
  });
});
