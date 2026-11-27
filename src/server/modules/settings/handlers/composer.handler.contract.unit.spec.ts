import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { ComposerService } from '../services/composer.service';
import { ComposerHandler } from './composer.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-composer-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de configuração com o `config/composer.yaml` dado (sem texto, um só com a versão). */
function configured(text = 'version: 1\n'): string {
  const dir = root();
  mkdirSync(join(dir, 'config'));
  writeFileSync(join(dir, 'config/composer.yaml'), text);
  return dir;
}

function repository(config: string): ComposerRepository {
  return new ComposerRepository(new FsAdapter(config), new FsAdapter(root()));
}

function handler(config: string): ComposerHandler {
  return new ComposerHandler(new ComposerService(repository(config)));
}

describe('ComposerHandler (contract)', () => {
  test('[STCMPH-CTR-U01] serves the composer operation of the settings contract', () => {
    expect(handler(configured()).contract).toBe(settingsContract.composer);
  });

  test('[STCMPH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(handler(configured('version: 1\neffort: max\npermissionMode: auto\n')), {}),
    ).toStrictEqual({ ok: true, value: { effort: 'max', permissionMode: 'auto' } });
  });
});
