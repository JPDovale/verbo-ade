import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { ModelsService } from '../services/models.service';
import { HarnessesService } from '../services/harnesses.service';
import { RuntimeService } from '../services/runtime.service';
import { HarnessesHandler } from './harnesses.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O handler sobre os dois harnesses, numa máquina ainda sem conta. */
function handler(): HarnessesHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-harnesses-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  const mcps = new McpsRepository(new MemoryMock());
  const accounts = new AccountService(registry, new MemoryMock({}), documents, mcps);
  const runtimes = new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' }));
  const models = new ModelsService(registry, accounts, runtimes, new RecordedMock());
  return new HarnessesHandler(new HarnessesService(runtimes, models, new FixedMock()));
}

describe('HarnessesHandler (contract)', () => {
  test('[CNHRNH-CTR-U01] serves the harnesses operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.harnesses);
  });

  test('[CNHRNH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(handler(), {});
    expect(answer).toStrictEqual({ ok: true, value: { harnesses: [...HarnessMock.harnesses] } });
    expect(connectionsContract.harnesses.output.safeParse(answer.ok && answer.value).success).toBe(
      true,
    );
  });
});
