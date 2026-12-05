import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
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

describe('StatusHandler', () => {
  test('[CNSTAH-BUS-U01] answers the status the service finds', async () => {
    const { dir, accounts } = account();
    const codex = new HarnessMock({
      harness: 'codex',
      status: ok({ signedIn: false, detail: 'Sem login.' }),
    });
    const handler = new StatusHandler(
      new StatusService(accounts, new RuntimeService(new HarnessMock(), codex), NAMES),
    );
    expect(await handler.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', signedIn: false, detail: 'Sem login.' },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'status',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
      },
    ]);
  });

  test('[CNSTAH-BUS-U02] a failure of the service is the answer', async () => {
    const handler = new StatusHandler(
      new StatusService(
        account().accounts,
        new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
        NAMES,
      ),
    );
    expect(await handler.handle({ id: 'codex-fantasma' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
  });

  test('[CNSTAH-BUS-U03] a failure of the provider is the answer', async () => {
    const broken = { code: 'cli-missing', message: 'O codex não está instalado.' };
    const handler = new StatusHandler(
      new StatusService(
        account().accounts,
        new RuntimeService(
          new HarnessMock(),
          new HarnessMock({ harness: 'codex', status: fail(broken) }),
        ),
        NAMES,
      ),
    );
    expect(await handler.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
