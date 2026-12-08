import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LayoutRepository } from '../repositories/layout.repository';
import { AppearanceService } from '../services/appearance.service';
import { BackdropHandler } from './backdrop.handler';

const roots: string[] = [];

/** Uma pasta de configuração vazia. */
function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-backdrop-contract-'));
  roots.push(dir);
  return dir;
}

/** Uma pasta de configuração com o `config/appearance.yaml` dado. */
function configured(text: string): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/appearance.yaml'), text);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): BackdropHandler {
  return new BackdropHandler(new AppearanceService(new LayoutRepository(new FsAdapter(dir))));
}

describe('BackdropHandler (contract)', () => {
  test('[SEBACH-CTR-U01] serves the backdrop operation of the settings contract', () => {
    expect(handler(root()).contract).toBe(settingsContract.backdrop);
  });

  test('[SEBACH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(handler(configured('version: 1\n')), { backdrop: 'ascii' }),
    ).toStrictEqual({
      ok: true,
      value: { backdrop: 'ascii' },
    });
  });
});
