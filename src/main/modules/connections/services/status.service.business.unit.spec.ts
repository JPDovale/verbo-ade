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
import { StatusService } from './status.service';
import { McpsRepository } from '../repositories/mcps.repository';

/** Os nomes das contas, para quando o provedor diz o e-mail (os roteiros aqui não dizem). */
const NAMES = new RegistryRepository(new FsAdapter(tmpdir()));

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma conta por assinatura no Claude Code e uma com API key no Codex. */
function accounts(): { dir: string; service: AccountService; registry: RegistryRepository } {
  const dir = mkdtempSync(join(tmpdir(), 'imago-status-'));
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
    registry,
    service: new AccountService(
      registry,
      new MemoryMock({ 'codex-trabalho': 'sk-1' }),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

describe('StatusService', () => {
  test('[CNSTAS-BUS-U01] answers what the claude code says about the account', async () => {
    const { dir, service: accountService } = accounts();
    const claude = new ClaudeMock({ status: ok({ signedIn: false, detail: 'Sem login.' }) });
    const codex = new CodexMock();
    const service = new StatusService(accountService, new RuntimeService(claude, codex), NAMES);
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', signedIn: false, detail: 'Sem login.' },
    });
    expect(claude.calls).toStrictEqual([
      {
        method: 'status',
        account: {
          home: join(dir, 'connections', 'claude-code-pessoal', 'home'),
          apiKey: undefined,
        },
      },
    ]);
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CNSTAS-BUS-U02] a codex account asks the codex, and its failure is the answer', async () => {
    const { dir, service: accountService } = accounts();
    const broken = { code: 'cli-missing', message: 'O codex não está instalado.' };
    const claude = new ClaudeMock();
    const codex = new CodexMock({ status: fail(broken) });
    const service = new StatusService(accountService, new RuntimeService(claude, codex), NAMES);
    expect(await service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: broken });
    expect(codex.calls).toStrictEqual([
      {
        method: 'status',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
      },
    ]);
    expect(claude.calls).toStrictEqual([]);
  });

  test('[CNSTAS-BUS-U03] an unknown account fails without calling any provider', async () => {
    const { service: accountService } = accounts();
    const claude = new ClaudeMock();
    const codex = new CodexMock();
    const service = new StatusService(accountService, new RuntimeService(claude, codex), NAMES);
    expect(await service.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect([...claude.calls, ...codex.calls]).toStrictEqual([]);
  });

  test('[CNSTAS-BUS-U04] when the provider tells the e-mail of the account, the account is named by it', async () => {
    const { registry, service: accountService } = accounts();
    const claude = new ClaudeMock({
      status: ok({ signedIn: true, detail: 'Conectada.', email: 'ana@exemplo.com' }),
    });
    const service = new StatusService(
      accountService,
      new RuntimeService(claude, new CodexMock()),
      registry,
    );
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', signedIn: true, detail: 'Conectada.' },
    });
    expect(registry.find('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: {
        id: 'claude-code-pessoal',
        provider: 'claude-code',
        label: 'ana@exemplo.com',
        auth: 'subscription',
      },
    });
  });
});
