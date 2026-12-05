import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { IconsHandler } from './icons.handler';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-icons-handler-'));
  roots.push(dir);
  mkdirSync(join(dir, 'config'));
  mkdirSync(join(dir, 'icons'));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(dir, path), text));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): IconsHandler {
  return new IconsHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('IconsHandler', () => {
  test('[ICON0-BUS-U01] changes the pack through the service and answers the new appearance', async () => {
    const dir = folder();
    expect(await handler(dir).handle({ icons: 'neon' })).toStrictEqual({
      ok: true,
      value: { icons: 'neon' },
    });
    expect(readFileSync(join(dir, 'config/appearance.yaml'), 'utf8')).toBe(
      'version: 1\nicons: neon\n',
    );
  });
});
