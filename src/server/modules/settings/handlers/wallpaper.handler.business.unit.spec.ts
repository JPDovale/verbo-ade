import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { WallpaperService } from '../services/wallpaper.service';
import { WallpaperHandler } from './wallpaper.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-wallpaper-handler-'));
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

function handler(dir: string): WallpaperHandler {
  return new WallpaperHandler(new WallpaperService(new LayoutRepository(new FsAdapter(dir))));
}

describe('WallpaperHandler', () => {
  test('[SEWALH-BUS-U01] answers the saved wallpaper, with its type', async () => {
    const dir = configured({ 'wallpaper.png': Buffer.from(PNG, 'base64') });
    expect(await handler(dir).handle()).toStrictEqual({
      ok: true,
      value: { mediaType: 'image/png', data: PNG },
    });
  });

  test('[SEWALH-BUS-U02] with no wallpaper saved, answers null', async () => {
    expect(await handler(root()).handle()).toStrictEqual({ ok: true, value: null });
  });
});
