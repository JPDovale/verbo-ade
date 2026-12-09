import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { GlassHandler } from './glass.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-glass-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): GlassHandler {
  return new GlassHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('GlassHandler (validation)', () => {
  test('[SEGLAH-VAL-U01] refuses a level above 100', async () => {
    expect(
      await dispatch(handler(root()), { glass: { transparency: 101, blur: 50 } }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'glass.transparency: Too big: expected number to be <=100',
      },
    });
  });

  test('[SEGLAH-VAL-U02] refuses a level that is not a whole number', async () => {
    expect(
      await dispatch(handler(root()), { glass: { transparency: 50, blur: 2.5 } }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'glass.blur: Invalid input: expected int, received number',
      },
    });
  });

  test('[SEGLAH-VAL-U03] refuses a glass with fields the contract does not know', async () => {
    expect(
      await dispatch(handler(root()), { glass: { transparency: 50, blur: 50, tint: 3 } }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'glass: Unrecognized key: "tint"' },
    });
  });
});
