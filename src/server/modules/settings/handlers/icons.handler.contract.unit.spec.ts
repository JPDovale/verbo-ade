import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { IconsHandler } from './icons.handler';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-icons-contract-'));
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

describe('IconsHandler (contract)', () => {
  test('[ICON0-CTR-U01] serves the icons operation of the settings contract', () => {
    expect(handler(folder()).contract).toBe(settingsContract.icons);
  });

  test('[ICON0-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(folder()), { icons: null })).toStrictEqual({
      ok: true,
      value: {},
    });
  });
});
