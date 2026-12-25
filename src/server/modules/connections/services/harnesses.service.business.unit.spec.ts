import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { HarnessesService } from './harnesses.service';
import { ModelsService } from './models.service';
import { RuntimeService } from './runtime.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma conta por assinatura no Claude Code. */
const CASA: Connection = {
  id: 'claude-casa',
  provider: 'claude-code',
  label: 'Casa',
  auth: 'subscription',
};

/** Os harnesses dados, com as contas dadas. */
function world(
  first: HarnessMock,
  second: HarnessMock,
  connections: readonly Connection[] = [],
): {
  service: HarnessesService;
  models: ModelsService;
  runtimes: RuntimeService;
  transport: RecordedMock;
} {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-harnesses-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  connections.forEach((connection) => registry.add(connection));
  const mcps = new McpsRepository(new MemoryMock());
  const accounts = new AccountService(registry, new MemoryMock({}), documents, mcps);
  const runtimes = new RuntimeService(first, second);
  const transport = new RecordedMock();
  const models = new ModelsService(registry, accounts, runtimes, transport);
  const service = new HarnessesService(runtimes, models, new FixedMock());
  return { service, models, runtimes, transport };
}

const NEWER = {
  models: [{ id: 'claude-opus-5-6', name: 'Opus 5.6' }],
  defaultModel: 'claude-opus-5-6',
};

describe('HarnessesService', () => {
  test('[CNHRNS-BUS-U01] answers what each registered harness declares, in the order of the assembly', () => {
    const { service, runtimes } = world(new HarnessMock({ harness: 'codex' }), new HarnessMock());
    const answer = service.execute();
    expect(answer.ok && answer.value.harnesses.map((harness) => harness.id)).toStrictEqual([
      'codex',
      'claude-code',
    ]);
    expect(answer).toStrictEqual({ ok: true, value: { harnesses: [...runtimes.descriptors] } });
  });

  test('[CNHRNS-BUS-U02] two adapters that declare the same id are one harness: the last one', () => {
    const later = new HarnessMock();
    const { service, runtimes } = world(new HarnessMock(), later);
    expect(service.execute()).toStrictEqual({
      ok: true,
      value: { harnesses: [later.descriptor] },
    });
    expect(runtimes.execute('claude-code')).toBe(later);
  });

  test('[CNHRNS-BUS-U03] answers at once, and the models the harnesses list arrive later with a notice', async () => {
    const claude = new HarnessMock({ models: ok(NEWER) });
    const { service, models, runtimes, transport } = world(
      claude,
      new HarnessMock({ harness: 'codex' }),
      [CASA],
    );
    expect(service.execute()).toStrictEqual({
      ok: true,
      value: { harnesses: [...HarnessMock.harnesses] },
    });
    expect(await models.execute(Date.parse('2026-11-26T12:00:00.000Z'))).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(runtimes.descriptors[0]).toStrictEqual({ ...HarnessMock.claude, ...NEWER });
    expect(transport.published).toStrictEqual([{ name: 'connections:harnesses', data: {} }]);
    expect(claude.calls.map((call) => call.method)).toStrictEqual(['models']);
  });
});
