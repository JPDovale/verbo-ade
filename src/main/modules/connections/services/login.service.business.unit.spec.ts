import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { RuntimeService } from './runtime.service';
import { LoginService } from './login.service';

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
    service: new AccountService(registry, new MemoryMock({ 'codex-trabalho': 'sk-1' }), documents),
  };
}

describe('LoginService', () => {
  test('[CNLOGS-BUS-U01] signs a claude-code account in, inside its own home', async () => {
    const { dir, service: accountService } = accounts();
    const claude = new ClaudeMock({ login: ok('Login concluído.') });
    const codex = new CodexMock();
    const service = new LoginService(accountService, new RuntimeService(claude, codex));
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', detail: 'Login concluído.' },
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
  });

  test('[CNLOGS-BUS-U02] a codex account signs in on the codex, and its failure is the answer', async () => {
    const { dir, service: accountService } = accounts();
    const refused = {
      code: 'login-not-needed',
      message: 'Esta conta usa uma API key: não há login.',
    };
    const claude = new ClaudeMock();
    const codex = new CodexMock({ login: fail(refused) });
    const service = new LoginService(accountService, new RuntimeService(claude, codex));
    expect(await service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: refused });
    expect(codex.calls).toStrictEqual([
      {
        method: 'login',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
      },
    ]);
    expect(claude.calls).toStrictEqual([]);
  });

  test('[CNLOGS-BUS-U03] an unknown account fails without calling any provider', async () => {
    const { service: accountService } = accounts();
    const claude = new ClaudeMock();
    const codex = new CodexMock();
    const service = new LoginService(accountService, new RuntimeService(claude, codex));
    expect(await service.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect([...claude.calls, ...codex.calls]).toStrictEqual([]);
  });
});
