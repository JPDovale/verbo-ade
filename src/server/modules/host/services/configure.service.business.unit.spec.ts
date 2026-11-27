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
import { ConfigureService } from './configure.service';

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

const network = { enabled: true, host: '100.64.0.1', port: 7421 };
const tls = { cert: '/c.pem', key: '/k.pem' };
const base = { version: 1, id: 's1', name: 'maquina' };

describe('ConfigureService', () => {
  test('[CONFIG-BUS-U01] writes the network without touching the TLS when none is given', () => {
    const identity = identityOf();
    identity.tls(tls);
    expect(new ConfigureService(identity).execute(network)).toStrictEqual({
      ok: true,
      value: { ...base, network, tls },
    });
  });

  test('[CONFIG-BUS-U02] writes the TLS given with the network, and null takes it off', () => {
    const identity = identityOf();
    const service = new ConfigureService(identity);
    expect(service.execute(network, tls)).toStrictEqual({
      ok: true,
      value: { ...base, network, tls },
    });
    expect(service.execute(network, null)).toStrictEqual({
      ok: true,
      value: { ...base, network, tls: null },
    });
    expect(identity.current()).toStrictEqual({ ok: true, value: { ...base, network, tls: null } });
  });

  test('[CONFIG-BUS-U03] passes on a failure to write the network', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'server.json': broken });
    expect(new ConfigureService(identityOf(documents)).execute(network, tls)).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
