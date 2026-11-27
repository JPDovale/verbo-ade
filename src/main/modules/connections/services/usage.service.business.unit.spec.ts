import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { Quota } from '../../../../shared/schemas/connection.schema';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { RuntimeService } from './runtime.service';
import { UsageService } from './usage.service';
import { McpsRepository } from '../repositories/mcps.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const weekly: Quota = {
  status: 'warning',
  plan: 'max',
  windows: [
    { kind: 'session', used: 40, resetsAt: '2026-11-27T15:00:00.000Z' },
    { kind: 'weekly', used: 90 },
  ],
};

/** Uma conta por assinatura no Claude Code (que responde o uso) e uma no Codex (que não responde). */
function world(): { dir: string; service: UsageService } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-usage-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  const accounts = new AccountService(
    registry,
    new MemoryMock({}),
    documents,
    new McpsRepository(new MemoryMock()),
  );
  const runtimes = new RuntimeService(
    new ClaudeMock({ usage: ok(weekly) }),
    new CodexMock({ usage: fail({ code: 'usage-unavailable', message: 'sem rede' }) }),
  );
  return { dir, service: new UsageService(registry, accounts, runtimes) };
}

describe('UsageService', () => {
  test('[CNUSGS-BUS-U01] asks each account its usage; one that does not answer is unknown, with why', async () => {
    const { service } = world();
    expect(await service.execute()).toStrictEqual({
      ok: true,
      value: {
        accounts: [
          { connection: 'claude-casa', provider: 'claude-code', label: 'Casa', ...weekly },
          {
            connection: 'codex-trabalho',
            provider: 'codex',
            label: 'Trabalho',
            status: 'unknown',
            windows: [],
            detail: 'sem rede',
          },
        ],
      },
    });
  });

  test('[CNUSGS-BUS-U02] with no account, no usage; an unreadable registry is the failure', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'verbo-usage-'));
    dirs.push(dir);
    const documents = new FsAdapter(dir);
    const registry = new RegistryRepository(documents);
    const runtimes = new RuntimeService(new ClaudeMock(), new CodexMock());
    const empty = new UsageService(
      registry,
      new AccountService(
        registry,
        new MemoryMock({}),
        documents,
        new McpsRepository(new MemoryMock()),
      ),
      runtimes,
    );
    expect(await empty.execute()).toStrictEqual({ ok: true, value: { accounts: [] } });
    const broken = new FsAdapter(dir);
    broken.writeData('connections.yaml', { version: 2 });
    expect((await empty.execute()).ok).toBe(false);
  });
});
