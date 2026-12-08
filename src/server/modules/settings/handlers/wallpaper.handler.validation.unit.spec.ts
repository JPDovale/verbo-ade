import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { WallpaperService } from '../services/wallpaper.service';
import { WallpaperHandler } from './wallpaper.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-wallpaper-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): WallpaperHandler {
  return new WallpaperHandler(new WallpaperService(new LayoutRepository(new FsAdapter(dir))));
}

describe('WallpaperHandler (validation)', () => {
  test('[SEWALH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { path: '/tmp/x.png' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "path"' },
    });
  });
});
