import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { ModelsService } from './models.service';
import { RuntimeService } from './runtime.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma conta por assinatura no harness dado. */
function account(id: string, provider: string): Connection {
  return { id, provider, label: id, auth: 'subscription' };
}

/** Os dois harnesses dados, com as contas dadas. */
function world(
  claude: HarnessMock,
  codex: HarnessMock,
  connections: readonly Connection[],
): { service: ModelsService; runtimes: RuntimeService; transport: RecordedMock; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-models-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  connections.forEach((connection) => registry.add(connection));
  const mcps = new McpsRepository(new MemoryMock());
  const accounts = new AccountService(registry, new MemoryMock({}), documents, mcps);
  const runtimes = new RuntimeService(claude, codex);
  const transport = new RecordedMock();
  return {
    service: new ModelsService(registry, accounts, runtimes, transport),
    runtimes,
    transport,
    dir,
  };
}

const NOON = Date.parse('2026-11-26T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;

const NEWER = {
  models: [
    { id: 'claude-opus-5-6', name: 'Opus 5.6' },
    { id: 'claude-opus-5-5', name: 'Opus 5.5' },
  ],
  defaultModel: 'claude-opus-5-5',
};

const DOWN = fail({
  code: 'models-unavailable',
  message: 'O Claude Code não listou os modelos: sem rede',
});

describe('ModelsService', () => {
  test('[CNMODS-BUS-U01] a harness with an account lists its models, which its descriptor then declares, with a notice', async () => {
    const claude = new HarnessMock({ models: ok(NEWER) });
    const codex = new HarnessMock({ harness: 'codex' });
    const { service, runtimes, transport, dir } = world(claude, codex, [
      account('claude-casa', 'claude-code'),
    ]);
    expect(await service.execute(NOON)).toStrictEqual({ ok: true, value: true });
    expect(runtimes.descriptors).toStrictEqual([
      { ...HarnessMock.claude, ...NEWER },
      HarnessMock.codex,
    ]);
    expect(transport.published).toStrictEqual([{ name: 'connections:harnesses', data: {} }]);
    expect(claude.calls).toStrictEqual([
      {
        method: 'models',
        account: { home: join(dir, 'connections', 'claude-casa', 'home'), apiKey: undefined },
      },
    ]);
    expect(codex.calls).toStrictEqual([]);
  });

  test('[CNMODS-BUS-U02] the same models as declared change nothing and notify nobody', async () => {
    const codex = new HarnessMock({ harness: 'codex' });
    const { service, runtimes, transport } = world(new HarnessMock(), codex, [
      account('codex-casa', 'codex'),
    ]);
    expect(await service.execute(NOON)).toStrictEqual({ ok: true, value: false });
    expect(runtimes.descriptors).toStrictEqual([...HarnessMock.harnesses]);
    expect(transport.published).toStrictEqual([]);
    expect(codex.calls.map((call) => call.method)).toStrictEqual(['models']);
  });

  test('[CNMODS-BUS-U03] within an hour of a listing the harness is not asked again; after it, it is', async () => {
    const claude = new HarnessMock({ models: ok(NEWER) });
    const { service } = world(claude, new HarnessMock({ harness: 'codex' }), [
      account('claude-casa', 'claude-code'),
    ]);
    await service.execute(NOON);
    expect(await service.execute(NOON + HOUR - 1)).toStrictEqual({ ok: true, value: false });
    expect(claude.calls.map((call) => call.method)).toStrictEqual(['models']);
    expect(await service.execute(NOON + HOUR)).toStrictEqual({ ok: true, value: false });
    expect(claude.calls.map((call) => call.method)).toStrictEqual(['models', 'models']);
  });

  test('[CNMODS-BUS-U04] an account that does not answer passes to the next; none answering, the next round asks again', async () => {
    const claude = new HarnessMock({ models: DOWN });
    const { service, runtimes, transport } = world(claude, new HarnessMock({ harness: 'codex' }), [
      account('claude-casa', 'claude-code'),
      account('claude-trabalho', 'claude-code'),
    ]);
    expect(await service.execute(NOON)).toStrictEqual({ ok: true, value: false });
    expect(await service.execute(NOON + 1)).toStrictEqual({ ok: true, value: false });
    expect(claude.calls.map((call) => call.account.home.endsWith('casa/home'))).toStrictEqual([
      true,
      false,
      true,
      false,
    ]);
    expect(runtimes.descriptors).toStrictEqual([...HarnessMock.harnesses]);
    expect(transport.published).toStrictEqual([]);
  });

  test('[CNMODS-BUS-U05] a round asked in the middle of another waits for the same one', async () => {
    const claude = new HarnessMock({ models: ok(NEWER) });
    const { service } = world(claude, new HarnessMock({ harness: 'codex' }), [
      account('claude-casa', 'claude-code'),
    ]);
    const first = service.execute(NOON);
    expect(service.execute(NOON + HOUR)).toBe(first);
    expect(await first).toStrictEqual({ ok: true, value: true });
    expect(claude.calls.map((call) => call.method)).toStrictEqual(['models']);
  });
});
