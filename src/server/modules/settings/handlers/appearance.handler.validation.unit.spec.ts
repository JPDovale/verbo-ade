import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { AppearanceHandler } from './appearance.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-appearance-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): AppearanceHandler {
  return new AppearanceHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('AppearanceHandler (validation)', () => {
  test('[SEAPPH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { theme: 'escuro' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "theme"' },
    });
  });

  test('[SEAPPH-VAL-U02] refuses a missing input', async () => {
    expect(await dispatch(handler(root()), null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
  });

  test('[SEAPPH-VAL-U03] refuses an input that is not an object', async () => {
    expect(await dispatch(handler(root()), 'escuro')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received string',
      },
    });
  });
});
