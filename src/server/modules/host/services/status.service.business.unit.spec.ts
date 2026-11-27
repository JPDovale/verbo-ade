import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from '../repositories/identity.repository';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { IdentityService } from './identity.service';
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

function serviceOf(identity: IdentityRepository, turns: TurnsRepository): StatusService {
  return new StatusService(identity, new IdentityService(identity, new FixedMock()), turns);
}

const server = { id: 's1', name: 'maquina', version: '1.2.3', build: 'b1' };

describe('StatusService', () => {
  test('[STAT0-BUS-U01] answers who the server is, the protocol, that it is idle and the network', () => {
    expect(serviceOf(identityOf(), new TurnsRepository()).execute()).toStrictEqual({
      ok: true,
      value: {
        server,
        protocol: 1,
        busy: false,
        network: { enabled: false, host: '127.0.0.1', port: 7420, tls: false },
      },
    });
  });

  test('[STAT0-BUS-U02] is busy with a turn running or waiting, and tells when there is TLS', () => {
    const identity = identityOf();
    identity.tls({ cert: '/c.pem', key: '/k.pem' });
    const working = new TurnsRepository();
    working.start('c1');
    const asking = new TurnsRepository();
    asking.start('c2');
    void asking.ask('c2', { kind: 'permission', tool: 'Bash', input: 'ls' });
    const network = { enabled: false, host: '127.0.0.1', port: 7420, tls: true };
    expect(serviceOf(identity, working).execute()).toStrictEqual({
      ok: true,
      value: { server, protocol: 1, busy: true, network },
    });
    expect(serviceOf(identity, asking).execute()).toStrictEqual({
      ok: true,
      value: { server, protocol: 1, busy: true, network },
    });
  });

  test('[STAT0-BUS-U03] passes on a failure to read server.json or to know what is running', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'server.json': broken });
    const identity = identityOf();
    identity.current();
    const failing = new StatusService(
      identity,
      new IdentityService(identity, new FixedMock(undefined, { identity: broken })),
      new TurnsRepository(),
    );
    expect(serviceOf(identityOf(documents), new TurnsRepository()).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(failing.execute()).toStrictEqual({ ok: false, error: broken });
  });
});
