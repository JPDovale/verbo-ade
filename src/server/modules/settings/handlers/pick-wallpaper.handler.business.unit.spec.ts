import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { PickWallpaperService } from '../services/pick-wallpaper.service';
import { PickWallpaperHandler } from './pick-wallpaper.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-pick-wallpaper-handler-'));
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
const PNG = 'iVBORw0KGgo=';
const JPEG = '/9j/4AAQ';

function handler(dir: string): PickWallpaperHandler {
  const layout = new LayoutRepository(new FsAdapter(dir));
  return new PickWallpaperHandler(new PickWallpaperService(layout, new AppearanceService(layout)));
}

describe('PickWallpaperHandler', () => {
  test('[SEPIWH-BUS-U01] saves the image in place of the old one and puts it behind the windows', async () => {
    const dir = configured({
      'appearance.yaml': 'version: 1\ntheme: nord\n',
      'wallpaper.jpg': Buffer.from(JPEG, 'base64'),
    });
    expect(
      await handler(dir).handle({ wallpaper: { mediaType: 'image/png', data: PNG } }),
    ).toStrictEqual({ ok: true, value: { theme: 'nord', backdrop: 'image' } });
    expect(readFileSync(join(dir, 'config/wallpaper.png')).toString('base64')).toBe(PNG);
    expect(existsSync(join(dir, 'config/wallpaper.jpg'))).toBe(false);
  });

  test('[SEPIWH-BUS-U02] a failure of the service is the answer', async () => {
    const dir = configured({ 'appearance.yaml': 'version: 0\n' });
    expect(
      await handler(dir).handle({ wallpaper: { mediaType: 'image/png', data: PNG } }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-settings',
        message: 'config/appearance.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
