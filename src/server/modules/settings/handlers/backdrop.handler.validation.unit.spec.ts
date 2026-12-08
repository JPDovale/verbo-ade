import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { BackdropHandler } from './backdrop.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-backdrop-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): BackdropHandler {
  return new BackdropHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('BackdropHandler (validation)', () => {
  test('[SEBACH-VAL-U01] refuses a backdrop the app does not have', async () => {
    expect(await dispatch(handler(root()), { backdrop: 'video' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'backdrop: Invalid option: expected one of "ascii"|"image"|"plain"',
      },
    });
  });

  test('[SEBACH-VAL-U02] refuses an input without the backdrop', async () => {
    expect(await dispatch(handler(root()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'backdrop: Invalid option: expected one of "ascii"|"image"|"plain"',
      },
    });
  });

  test('[SEBACH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { backdrop: 'ascii', save: false })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "save"' },
    });
  });
});
