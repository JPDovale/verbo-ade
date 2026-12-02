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
};

const handlers = [new RestartHandler(new RestartService(new TurnsRepository(), new FixedMock()))];

describe('ServeService', () => {
  test('[SERVE-BUS-U01] serves the handlers on the local socket', async () => {
    const transport = new RecordedMock();
    expect(
      await new ServeService(transport, identityOf()).execute(handlers, gate, '/run/verbo.sock'),
    ).toStrictEqual({ ok: true, value: '/run/verbo.sock' });
    expect(transport.calls).toStrictEqual([
      { kind: 'listen', channels: ['host:restart'], local: '/run/verbo.sock' },
    ]);
    expect(transport.gate).toBe(gate);
  });

  test('[SERVE-BUS-U03] passes on a local socket that does not open', async () => {
    const transport = new RecordedMock({ listen: broken });
    expect(
      await new ServeService(transport, identityOf()).execute(handlers, gate, '/run/verbo.sock'),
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
