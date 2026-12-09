import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { PickWallpaperService } from '../services/pick-wallpaper.service';
import { PickWallpaperHandler } from './pick-wallpaper.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-pick-wallpaper-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Os bytes de uma imagem de mentira, em base64. */
const PNG = 'iVBORw0KGgo=';

function handler(dir: string): PickWallpaperHandler {
  const layout = new LayoutRepository(new FsAdapter(dir));
  return new PickWallpaperHandler(new PickWallpaperService(layout, new AppearanceService(layout)));
}

describe('PickWallpaperHandler (validation)', () => {
  test('[SEPIWH-VAL-U01] refuses a file that is not one of the images the app shows', async () => {
    expect(
      await dispatch(handler(root()), { wallpaper: { mediaType: 'image/svg+xml', data: PNG } }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'wallpaper.mediaType: Invalid option: expected one of "image/png"|"image/jpeg"|"image/gif"|"image/webp"',
      },
    });
  });

  test('[SEPIWH-VAL-U02] refuses bytes that are not base64', async () => {
    expect(
      await dispatch(handler(root()), { wallpaper: { mediaType: 'image/png', data: 'não é' } }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'wallpaper.data: Invalid base64-encoded string' },
    });
  });
});
