import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { LoginsRepository } from '../repositories/logins.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { RuntimeService } from '../services/runtime.service';
import { LoginService } from '../services/login.service';
import { LoginHandler } from './login.handler';
import { McpsRepository } from '../repositories/mcps.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

/** Uma pasta privada com a conta `codex-trabalho` (API key). */
function account(): { dir: string; accounts: AccountService } {
  const dir = tempDir();
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  return {
    dir,
    accounts: new AccountService(
      registry,
      new MemoryMock({ 'codex-trabalho': 'sk-1' }),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

function handler(): LoginHandler {
  return new LoginHandler(
    new LoginService(
      account().accounts,
      new RuntimeService(new ClaudeMock(), new CodexMock()),
      new LoginsRepository(),
    ),
  );
}

describe('LoginHandler (contract)', () => {
  test('[CNLOGH-CTR-U01] serves the login operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.login);
  });

  test('[CNLOGH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', url: 'https://login.example/authorize', needsCode: false },
    });
  });
});
