import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { LoginsRepository } from '../repositories/logins.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { RuntimeService } from './runtime.service';
import { LoginService } from './login.service';
import { McpsRepository } from '../repositories/mcps.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma conta por assinatura no Claude Code e uma com API key no Codex. */
function accounts(): { dir: string; service: AccountService } {
  const dir = mkdtempSync(join(tmpdir(), 'imago-login-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'claude-code-pessoal',
    provider: 'claude-code',
    label: 'Pessoal',
    auth: 'subscription',
  });
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  return {
    dir,
    service: new AccountService(
      registry,
      new MemoryMock({ 'codex-trabalho': 'sk-1' }),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

const FLOW: SignInFlow = {
  url: 'https://claude.ai/oauth/authorize?code=true',
  needsCode: true,
  answer: () => {},
  cancel: () => {},
  done: new Promise(() => {}),
};

describe('LoginService', () => {
  test('[CNLOGS-BUS-U01] starts the login of a claude-code account inside its own home, and keeps it', async () => {
    const { dir, service: accountService } = accounts();
    const claude = new ClaudeMock({ login: ok(FLOW) });
    const codex = new CodexMock();
    const logins = new LoginsRepository();
    const service = new LoginService(accountService, new RuntimeService(claude, codex), logins);
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: {
        id: 'claude-code-pessoal',
        url: 'https://claude.ai/oauth/authorize?code=true',
        needsCode: true,
      },
    });
    expect(claude.calls).toStrictEqual([
      {
        method: 'login',
        account: {
          home: join(dir, 'connections', 'claude-code-pessoal', 'home'),
          apiKey: undefined,
        },
      },
    ]);
    expect(codex.calls).toStrictEqual([]);
    expect(logins.find('claude-code-pessoal')).toBe(FLOW);
  });

  test('[CNLOGS-BUS-U02] a codex account signs in on the codex, and its failure is the answer', async () => {
    const { dir, service: accountService } = accounts();
    const refused = {
      code: 'login-not-needed',
      message: 'Esta conta usa uma API key: não há login.',
    };
    const claude = new ClaudeMock();
    const codex = new CodexMock({ login: fail(refused) });
    const logins = new LoginsRepository();
    const service = new LoginService(accountService, new RuntimeService(claude, codex), logins);
    expect(await service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: refused });
    expect(codex.calls).toStrictEqual([
      {
        method: 'login',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
      },
    ]);
    expect(claude.calls).toStrictEqual([]);
    expect(logins.find('codex-trabalho')).toBe(undefined);
  });

  test('[CNLOGS-BUS-U03] an unknown account fails without calling any provider', async () => {
    const { service: accountService } = accounts();
    const claude = new ClaudeMock();
    const codex = new CodexMock();
    const logins = new LoginsRepository();
    const service = new LoginService(accountService, new RuntimeService(claude, codex), logins);
    expect(await service.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect([...claude.calls, ...codex.calls]).toStrictEqual([]);
    expect(logins.find('codex-fantasma')).toBe(undefined);
  });
});
