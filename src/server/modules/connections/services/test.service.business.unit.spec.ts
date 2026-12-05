import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { RuntimeService } from './runtime.service';
import { TestService } from './test.service';
import { McpsRepository } from '../repositories/mcps.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma conta por assinatura no Claude Code e uma com API key no Codex. */
function accounts(): { dir: string; service: AccountService } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-test-'));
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

describe('TestService', () => {
  test('[CNTESS-BUS-U01] without a prompt, asks the probe question in the workspace of the account', async () => {
    const { dir, service: accountService } = accounts();
    const claude = new HarnessMock({ ask: ok('ok') });
    const codex = new HarnessMock({ harness: 'codex' });
    const service = new TestService(accountService, new RuntimeService(claude, codex));
    expect(await service.execute({ id: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', reply: 'ok' },
    });
    expect(claude.calls).toStrictEqual([
      {
        method: 'ask',
        account: {
          home: join(dir, 'connections', 'claude-code-pessoal', 'home'),
          apiKey: undefined,
        },
        question: {
          prompt: 'Responda apenas com a palavra: ok',
          cwd: join(dir, 'connections', 'claude-code-pessoal', 'workspace'),
        },
      },
    ]);
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CNTESS-BUS-U02] asks the given prompt, on the codex for a codex account', async () => {
    const { dir, service: accountService } = accounts();
    const claude = new HarnessMock();
    const codex = new HarnessMock({ harness: 'codex', ask: ok('4') });
    const service = new TestService(accountService, new RuntimeService(claude, codex));
    expect(
      await service.execute({ id: 'codex-trabalho', prompt: 'Quanto é 2 + 2?' }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', reply: '4' },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'ask',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
        question: {
          prompt: 'Quanto é 2 + 2?',
          cwd: join(dir, 'connections', 'codex-trabalho', 'workspace'),
        },
      },
    ]);
    expect(claude.calls).toStrictEqual([]);
  });

  test('[CNTESS-BUS-U03] a failed answer of the provider is the answer', async () => {
    const { service: accountService } = accounts();
    const unauthorized = { code: 'unauthorized', message: 'API key inválida.' };
    const service = new TestService(
      accountService,
      new RuntimeService(
        new HarnessMock(),
        new HarnessMock({ harness: 'codex', ask: fail(unauthorized) }),
      ),
    );
    expect(await service.execute({ id: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: unauthorized,
    });
  });

  test('[CNTESS-BUS-U04] an unknown account fails without calling any provider', async () => {
    const { service: accountService } = accounts();
    const claude = new HarnessMock();
    const codex = new HarnessMock({ harness: 'codex' });
    const service = new TestService(accountService, new RuntimeService(claude, codex));
    expect(await service.execute({ id: 'codex-fantasma' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect([...claude.calls, ...codex.calls]).toStrictEqual([]);
  });
});
