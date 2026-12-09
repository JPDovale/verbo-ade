import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { WallpaperService } from '../services/wallpaper.service';
import { WallpaperHandler } from './wallpaper.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-wallpaper-contract-'));
  roots.push(dir);
  return dir;
}

/** Uma pasta de configuração com os arquivos dados em `config/`. */
function configured(files: Readonly<Record<string, string | Buffer>>): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  Object.entries(files).forEach(([name, data]) => writeFileSync(join(dir, 'config', name), data));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Os bytes de uma imagem de mentira, em base64. */
const JPEG = '/9j/4AAQ';

function handler(dir: string): WallpaperHandler {
  return new WallpaperHandler(new WallpaperService(new LayoutRepository(new FsAdapter(dir))));
}

describe('WallpaperHandler (contract)', () => {
  test('[SEWALH-CTR-U01] serves the wallpaper operation of the settings contract', () => {
    expect(handler(root()).contract).toBe(settingsContract.wallpaper);
  });

  test('[SEWALH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const dir = configured({ 'wallpaper.jpg': Buffer.from(JPEG, 'base64') });
    expect(await dispatch(handler(dir), {})).toStrictEqual({
      ok: true,
      value: { mediaType: 'image/jpeg', data: JPEG },
    });
  });
});
