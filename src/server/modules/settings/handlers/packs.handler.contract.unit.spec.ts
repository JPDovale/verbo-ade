import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { PacksService } from '../services/packs.service';
import { PacksHandler } from './packs.handler';

const roots: string[] = [];

/** Uma pasta de configuração com os arquivos dados (caminho relativo e texto). */
function folder(files: Readonly<Record<string, string>> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-packs-contract-'));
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

describe('PacksHandler (contract)', () => {
  test('[PACKS-CTR-U01] serves the packs operation of the settings contract', () => {
    expect(handler(folder()).contract).toBe(settingsContract.packs);
  });

  test('[PACKS-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(folder()), {})).toStrictEqual({ ok: true, value: { packs: [] } });
  });
});
