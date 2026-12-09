import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from './appearance.service';
import { PickWallpaperService } from './pick-wallpaper.service';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-pick-wallpaper-service-'));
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

function service(dir: string): PickWallpaperService {
  const layout = new LayoutRepository(new FsAdapter(dir));
  return new PickWallpaperService(layout, new AppearanceService(layout));
}

describe('PickWallpaperService', () => {
  test('[SEPIWS-BUS-U01] saves the image and makes it the backdrop, keeping the rest of the appearance', () => {
    const dir = configured({ 'appearance.yaml': 'version: 1\nbackdrop: plain\nlanguage: pt\n' });
    expect(service(dir).execute({ mediaType: 'image/gif', data: PNG })).toStrictEqual({
      ok: true,
      value: { backdrop: 'image', language: 'pt' },
    });
    expect(readFileSync(join(dir, 'config/wallpaper.gif')).toString('base64')).toBe(PNG);
  });

  test('[SEPIWS-BUS-U02] an image that cannot be saved leaves the appearance as it was', () => {
    const dir = configured({ 'appearance.yaml': 'version: 1\nbackdrop: plain\n' });
    mkdirSync(join(dir, 'config/wallpaper.png'));
    writeFileSync(join(dir, 'config/wallpaper.png/keep'), 'x');
    const result = service(dir).execute({ mediaType: 'image/png', data: PNG });
    expect(result.ok).toBe(false);
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\nbackdrop: plain\n',
    );
  });
});
