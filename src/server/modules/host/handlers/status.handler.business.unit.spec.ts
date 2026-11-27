import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from '../repositories/identity.repository';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { IdentityService } from '../services/identity.service';
import { StatusService } from '../services/status.service';
import { StatusHandler } from './status.handler';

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

function handler(turns: TurnsRepository = new TurnsRepository()): StatusHandler {
  const identity = identityOf();
  return new StatusHandler(
    new StatusService(identity, new IdentityService(identity, new FixedMock()), turns),
  );
}

const idle = {
  server: { id: 's1', name: 'maquina', version: '1.2.3', build: 'b1' },
  protocol: 1,
  busy: false,
  network: { enabled: false, host: '127.0.0.1', port: 7420, tls: false },
};

describe('StatusHandler', () => {
  test('[STATUS-BUS-U01] answers how the server is through the service', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    expect(await handler().handle({})).toStrictEqual({ ok: true, value: idle });
    expect(await handler(turns).handle({})).toStrictEqual({
      ok: true,
      value: { ...idle, busy: true },
    });
  });
});
