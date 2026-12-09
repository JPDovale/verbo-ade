import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { WallpaperService } from './wallpaper.service';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-wallpaper-service-'));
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

function service(dir: string): WallpaperService {
  return new WallpaperService(new LayoutRepository(new FsAdapter(dir)));
}

describe('WallpaperService', () => {
  test('[SEWALS-BUS-U01] reads the saved wallpaper from the repository', () => {
    const dir = configured({ 'wallpaper.webp': Buffer.from(PNG, 'base64') });
    expect(service(dir).execute()).toStrictEqual({
      ok: true,
      value: { mediaType: 'image/webp', data: PNG },
    });
  });

  test('[SEWALS-BUS-U02] with none saved, it is null', () => {
    expect(service(root()).execute()).toStrictEqual({ ok: true, value: null });
  });
});
