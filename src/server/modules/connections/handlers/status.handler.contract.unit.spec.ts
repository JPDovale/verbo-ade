import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { ok } from '../../../../shared/kernel/result';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { RuntimeService } from '../services/runtime.service';
import { StatusService } from '../services/status.service';
import { StatusHandler } from './status.handler';
import { McpsRepository } from '../repositories/mcps.repository';

/** Os nomes das contas, para quando o provedor diz o e-mail (os roteiros aqui não dizem). */
const NAMES = new RegistryRepository(new FsAdapter(tmpdir()));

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

function handler(): StatusHandler {
  const codex = new CodexMock({ status: ok({ signedIn: true, detail: 'Conectado como ana.' }) });
  return new StatusHandler(
    new StatusService(account().accounts, new RuntimeService(new ClaudeMock(), codex), NAMES),
  );
}

describe('StatusHandler (contract)', () => {
  test('[CNSTAH-CTR-U01] serves the status operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.status);
  });

  test('[CNSTAH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', signedIn: true, detail: 'Conectado como ana.' },
    });
  });
});
