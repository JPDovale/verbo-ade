import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { BindingsRepository } from '../repositories/bindings.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';
import { LeaveService } from '../services/leave.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

/** Um handler sobre uma pasta privada com a conta `codex-trabalho`. */
function handler(): RemoveHandler {
  const documents = new FsAdapter(tempDir());
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  return new RemoveHandler(
    new LeaveService(
      new RemoveService(registry, new MemoryMock(), documents, new BindingsRepository(documents)),
      new TransportMock(),
    ),
  );
}

describe('RemoveHandler (contract)', () => {
  test('[CNREMH-CTR-U01] serves the remove operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.remove);
  });

  test('[CNREMH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho' },
    });
  });
});
