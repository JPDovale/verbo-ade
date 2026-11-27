import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from '../repositories/identity.repository';
import { ok } from '../../../../shared/kernel/result';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import type { Gate } from '../../../shared/providers/transport/transport.provider';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { RestartHandler } from '../handlers/restart.handler';
import { RestartService } from './restart.service';
import { ServeService } from './serve.service';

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

const gate: Gate = {
  info: () => ok({ id: 's1', name: 'maquina', version: '1.2.3', build: 'b1' }),
  authorize: () => ok('d1'),
  pair: () => ok('tok'),
};

const handlers = [new RestartHandler(new RestartService(new TurnsRepository(), new FixedMock()))];
const off = { enabled: false, host: '127.0.0.1', port: 7420 };
const mesh = { enabled: true, host: '100.64.0.1', port: 7421 };

describe('ServeService', () => {
  test('[SERVE-BUS-U01] serves the handlers on the local socket, with the network off by default', async () => {
    const transport = new RecordedMock();
    expect(
      await new ServeService(transport, identityOf()).execute(handlers, gate, '/run/verbo.sock'),
    ).toStrictEqual({ ok: true, value: { local: '/run/verbo.sock', network: 'off' } });
    expect(transport.calls).toStrictEqual([
      { kind: 'listen', channels: ['host:restart'], local: '/run/verbo.sock' },
      { kind: 'expose', network: off, tls: null },
    ]);
    expect(transport.gate).toBe(gate);
  });

  test('[SERVE-BUS-U02] opens the network that server.json turns on, with its TLS', async () => {
    const identity = identityOf();
    const tls = { cert: '/c.pem', key: '/k.pem' };
    identity.network(mesh);
    identity.tls(tls);
    const transport = new RecordedMock();
    expect(
      await new ServeService(transport, identity).execute(handlers, gate, '/run/verbo.sock'),
    ).toStrictEqual({ ok: true, value: { local: '/run/verbo.sock', network: '100.64.0.1:7421' } });
    expect(transport.calls[1]).toStrictEqual({ kind: 'expose', network: mesh, tls });
  });

  test('[SERVE-BUS-U03] without the local socket, does not open the network', async () => {
    const transport = new RecordedMock({ listen: broken });
    expect(
      await new ServeService(transport, identityOf()).execute(handlers, gate, '/run/verbo.sock'),
    ).toStrictEqual({ ok: false, error: broken });
    expect(transport.calls.length).toBe(1);
  });

  test('[SERVE-BUS-U04] passes on a network that does not open', async () => {
    const identity = identityOf();
    identity.network(mesh);
    const transport = new RecordedMock({ hosts: { '100.64.0.1': broken } });
    expect(
      await new ServeService(transport, identity).execute(handlers, gate, '/run/verbo.sock'),
    ).toStrictEqual({ ok: false, error: broken });
  });

  test('[SERVE-BUS-U05] without server.json, serves nothing', async () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'server.json': broken });
    const transport = new RecordedMock();
    expect(
      await new ServeService(transport, identityOf(documents)).execute(handlers, gate, '/s'),
    ).toStrictEqual({ ok: false, error: broken });
    expect(transport.calls).toStrictEqual([]);
  });
});
