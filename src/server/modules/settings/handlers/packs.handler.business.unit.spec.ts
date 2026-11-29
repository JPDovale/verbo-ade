import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { PacksService } from '../services/packs.service';
import { PacksHandler } from './packs.handler';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-packs-handler-'));
  roots.push(dir);
  mkdirSync(join(dir, 'config'));
  mkdirSync(join(dir, 'icons'));
  Object.entries(files).forEach(([path, text]) => writeFileSync(join(dir, path), text));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): PacksHandler {
  return new PacksHandler(new PacksService(new LayoutRepository(new FsAdapter(dir))));
}

describe('PacksHandler', () => {
  test('[PACKS-BUS-U01] answers the packs of the user', async () => {
    expect(await handler(folder({ 'icons/meu.svg': '<svg/>' })).handle()).toStrictEqual({
      ok: true,
      value: { packs: [{ id: 'meu', source: '<svg/>' }] },
    });
  });
});
