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
import { AccountService } from '../services/account.service';
import { RuntimeService } from '../services/runtime.service';
import { TestService } from '../services/test.service';
import { TestHandler } from './test.handler';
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

describe('TestHandler', () => {
  test('[CNTESH-BUS-U01] passes the prompt to the service and answers the reply', async () => {
    const { dir, accounts } = account();
    const codex = new CodexMock({ ask: ok('4') });
    const handler = new TestHandler(
      new TestService(accounts, new RuntimeService(new ClaudeMock(), codex)),
    );
    expect(await handler.handle({ id: 'codex-trabalho', prompt: 'Quanto é 2 + 2?' })).toStrictEqual(
      {
        ok: true,
        value: { id: 'codex-trabalho', reply: '4' },
      },
    );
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
  });

  test('[CNTESH-BUS-U02] without a prompt, the service asks its probe question', async () => {
    const { dir, accounts } = account();
    const codex = new CodexMock();
    const handler = new TestHandler(
      new TestService(accounts, new RuntimeService(new ClaudeMock(), codex)),
    );
    expect(await handler.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', reply: 'ok' },
    });
    expect(codex.calls).toStrictEqual([
      {
        method: 'ask',
        account: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
        question: {
          prompt: 'Responda apenas com a palavra: ok',
          cwd: join(dir, 'connections', 'codex-trabalho', 'workspace'),
        },
      },
    ]);
  });

  test('[CNTESH-BUS-U03] a failure of the service is the answer', async () => {
    const unauthorized = { code: 'unauthorized', message: 'API key inválida.' };
    const handler = new TestHandler(
      new TestService(
        account().accounts,
        new RuntimeService(new ClaudeMock(), new CodexMock({ ask: fail(unauthorized) })),
      ),
    );
    expect(await handler.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: unauthorized,
    });
  });
});
