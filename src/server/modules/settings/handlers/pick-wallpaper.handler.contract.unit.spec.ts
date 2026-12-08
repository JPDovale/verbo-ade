import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { PickWallpaperService } from '../services/pick-wallpaper.service';
import { PickWallpaperHandler } from './pick-wallpaper.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-pick-wallpaper-contract-'));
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

describe('PickWallpaperHandler (contract)', () => {
  test('[SEPIWH-CTR-U01] serves the pickWallpaper operation of the settings contract', () => {
    expect(handler(root()).contract).toBe(settingsContract.pickWallpaper);
  });

  test('[SEPIWH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(handler(root()), { wallpaper: { mediaType: 'image/webp', data: PNG } }),
    ).toStrictEqual({ ok: true, value: { backdrop: 'image' } });
  });
});
