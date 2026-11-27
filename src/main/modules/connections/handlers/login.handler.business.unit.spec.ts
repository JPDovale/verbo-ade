import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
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

describe('LoginHandler', () => {
  test('[CNLOGH-BUS-U01] answers the login page the service starts, in the home of the account', async () => {
    const { dir, accounts } = account();
    const codex = new CodexMock();
    const logins = new LoginsRepository();
    const handler = new LoginHandler(
      new LoginService(accounts, new RuntimeService(new ClaudeMock(), codex), logins),
    );
    expect(await handler.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', url: 'https://login.example/authorize', needsCode: false },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'login',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
      },
    ]);
    expect(logins.find('codex-trabalho')?.url).toBe('https://login.example/authorize');
  });

  test('[CNLOGH-BUS-U02] a failure of the service is the answer', async () => {
    const failed = { code: 'login-failed', message: 'O login não terminou: cancelado' };
    const handler = new LoginHandler(
      new LoginService(
        account().accounts,
        new RuntimeService(new ClaudeMock(), new CodexMock({ login: fail(failed) })),
        new LoginsRepository(),
      ),
    );
    expect(await handler.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: failed,
    });
  });
});
