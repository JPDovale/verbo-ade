import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from '../repositories/identity.repository';
import { hostContract } from '../../../../shared/contracts/host.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { IdentityService } from '../services/identity.service';
import { NetworkService } from '../services/network.service';
import { StatusService } from '../services/status.service';
import { NetworkHandler } from './network.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-host-'));
  dirs.push(dir);
  return dir;
}

/** O `server.json` de uma pasta nova (o servidor `s1`, na máquina `maquina`). */
function identityOf(documents: DocumentsProvider = new FsAdapter(tempDir())): IdentityRepository {
  return new IdentityRepository(
    documents,
    new ScriptedMock('2026-11-26T12:00:00.000Z', ['s1']),
    new FixedMock(),
  );
}

function setup(): { handler: NetworkHandler; transport: RecordedMock } {
  const identity = identityOf();
  const transport = new RecordedMock();
  const status = new StatusService(
    identity,
    new IdentityService(identity, new FixedMock()),
    new TurnsRepository(),
  );
  return {
    handler: new NetworkHandler(new NetworkService(identity, transport, status)),
    transport,
  };
}

const mesh = { enabled: true, host: '100.64.0.1', port: 7421 };
const applied = {
  server: { id: 's1', name: 'maquina', version: '1.2.3', build: 'b1' },
  protocol: 1,
  busy: false,
  network: { ...mesh, tls: false },
};

describe('NetworkHandler (contract)', () => {
  test('[NETWOR-CTR-U01] serves the network operation of the host contract', () => {
    expect(setup().handler.contract).toBe(hostContract.network);
  });

  test('[NETWOR-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(setup().handler, mesh)).toStrictEqual({ ok: true, value: applied });
  });
});
