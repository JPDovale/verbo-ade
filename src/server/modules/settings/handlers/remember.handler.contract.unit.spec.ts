import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { settingsContract } from '../../../../shared/contracts/settings.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ComposerRepository } from '../repositories/composer.repository';
import { RememberService } from '../services/remember.service';
import { RememberHandler } from './remember.handler';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../../connections/services/runtime.service';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remember-contract-'));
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

function handler(config: string): RememberHandler {
  return new RememberHandler(
    new RememberService(
      repository(config),
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
    ),
  );
}

describe('RememberHandler (contract)', () => {
  test('[STREMH-CTR-U01] serves the remember operation of the settings contract', () => {
    expect(handler(configured()).contract).toBe(settingsContract.remember);
  });

  test('[STREMH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(handler(configured()), {
        composer: { account: 'codex-trabalho', approvalPolicy: 'untrusted' },
      }),
    ).toStrictEqual({
      ok: true,
      value: { account: 'codex-trabalho', approvalPolicy: 'untrusted' },
    });
  });
});
