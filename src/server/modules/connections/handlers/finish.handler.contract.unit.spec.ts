import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { ok } from '../../../../shared/kernel/result';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { LoginsRepository } from '../repositories/logins.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { FinishService } from '../services/finish.service';
import { RuntimeService } from '../services/runtime.service';
import { StatusService } from '../services/status.service';
import { FinishHandler } from './finish.handler';
import { McpsRepository } from '../repositories/mcps.repository';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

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

/** Uma pasta privada com a conta `claude-code-pessoal` (por assinatura). */
function account(): { dir: string; accounts: AccountService } {
  const dir = tempDir();
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'claude-code-pessoal',
    provider: 'claude-code',
    label: 'Pessoal',
    auth: 'subscription',
  });
  return {
    dir,
    accounts: new AccountService(
      registry,
      new MemoryMock(),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

const FLOW: SignInFlow = {
  url: 'https://claude.ai/oauth/authorize',
  needsCode: true,
  answer: () => {},
  cancel: () => {},
  done: Promise.resolve({ ok: true, value: undefined }),
};

function handler(): FinishHandler {
  const claude = new HarnessMock({
    status: ok({ signedIn: true, detail: 'Conectada (claude.ai).' }),
  });
  const logins = new LoginsRepository();
  logins.save('claude-code-pessoal', FLOW);
  return new FinishHandler(
    new FinishService(
      logins,
      new StatusService(
        account().accounts,
        new RuntimeService(claude, new HarnessMock({ harness: 'codex' })),
        NAMES,
      ),
      new TransportMock(),
    ),
  );
}

describe('FinishHandler (contract)', () => {
  test('[CNFINH-CTR-U01] serves the finish operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.finish);
  });

  test('[CNFINH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(), { id: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', signedIn: true, detail: 'Conectada (claude.ai).' },
    });
  });
});
