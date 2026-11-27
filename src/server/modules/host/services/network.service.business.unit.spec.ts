import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from '../repositories/identity.repository';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { IdentityService } from './identity.service';
import { NetworkService } from './network.service';
import { StatusService } from './status.service';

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

const broken = { code: 'io', message: 'disco cheio' };

const off = { enabled: false, host: '127.0.0.1', port: 7420 };
const mesh = { enabled: true, host: '100.64.0.1', port: 7421 };
const server = { id: 's1', name: 'maquina', version: '1.2.3', build: 'b1' };
const refusal = { code: 'address-unavailable', message: 'O endereço não abre.' };

function serviceOf(identity: IdentityRepository, transport: RecordedMock): NetworkService {
  return new NetworkService(
    identity,
    transport,
    new StatusService(
      identity,
      new IdentityService(identity, new FixedMock()),
      new TurnsRepository(),
    ),
  );
}

describe('NetworkService', () => {
  test('[NETW0-BUS-U01] writes the network, applies it and answers the new status', async () => {
    const identity = identityOf();
    const transport = new RecordedMock();
    expect(await serviceOf(identity, transport).execute(mesh)).toStrictEqual({
      ok: true,
      value: { server, protocol: 1, busy: false, network: { ...mesh, tls: false } },
    });
    expect(transport.calls).toStrictEqual([{ kind: 'expose', network: mesh, tls: null }]);
    expect(identity.current()).toStrictEqual({
      ok: true,
      value: { version: 1, id: 's1', name: 'maquina', network: mesh, tls: null },
    });
  });

  test('[NETW0-BUS-U02] applies the network with the TLS of server.json', async () => {
    const identity = identityOf();
    const tls = { cert: '/c.pem', key: '/k.pem' };
    identity.tls(tls);
    const transport = new RecordedMock();
    await serviceOf(identity, transport).execute(mesh);
    expect(transport.calls).toStrictEqual([{ kind: 'expose', network: mesh, tls }]);
  });

  test('[NETW0-BUS-U03] when the address does not open, the previous one is back, in the file and in the transport', async () => {
    const identity = identityOf();
    const transport = new RecordedMock({ hosts: { '100.64.0.1': refusal } });
    expect(await serviceOf(identity, transport).execute(mesh)).toStrictEqual({
      ok: false,
      error: refusal,
    });
    expect(transport.calls).toStrictEqual([
      { kind: 'expose', network: mesh, tls: null },
      { kind: 'expose', network: off, tls: null },
    ]);
    expect(identity.current()).toStrictEqual({
      ok: true,
      value: { version: 1, id: 's1', name: 'maquina', network: off, tls: null },
    });
  });

  test('[NETW0-BUS-U04] passes on a failure to read server.json, applying nothing', async () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'server.json': broken });
    const transport = new RecordedMock();
    expect(await serviceOf(identityOf(documents), transport).execute(mesh)).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(transport.calls).toStrictEqual([]);
  });
});
