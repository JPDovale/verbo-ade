import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from '../repositories/identity.repository';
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

describe('NetworkHandler (validation)', () => {
  test('[NETWOR-VAL-U01] refuses a port out of range, applying nothing', async () => {
    const { handler, transport } = setup();
    expect(await dispatch(handler, { ...mesh, port: 70_000 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'port: Too big: expected number to be <=65535' },
    });
    expect(transport.calls).toStrictEqual([]);
  });

  test('[NETWOR-VAL-U02] refuses a blank host', async () => {
    expect(await dispatch(setup().handler, { ...mesh, host: '   ' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'host: Too small: expected string to have >=1 characters',
      },
    });
  });

  test('[NETWOR-VAL-U03] refuses an input without enabled', async () => {
    expect(await dispatch(setup().handler, { host: '100.64.0.1', port: 7421 })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'enabled: Invalid input: expected boolean, received undefined',
      },
    });
  });

  test('[NETWOR-VAL-U04] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(setup().handler, { ...mesh, tls: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "tls"' },
    });
  });
});
