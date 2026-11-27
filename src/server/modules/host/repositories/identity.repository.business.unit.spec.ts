import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { IdentityRepository } from './identity.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-identity-'));
  dirs.push(dir);
  return dir;
}

const INSTANT = '2026-11-26T12:00:00.000Z';
const broken = { code: 'io', message: 'disco cheio' };

/** O `server.json` que nasce numa máquina chamada `maquina`, com o id `s1`. */
const created = {
  version: 1,
  id: 's1',
  name: 'maquina',
  network: { enabled: false, host: '127.0.0.1', port: 7420 },
  tls: null,
};

function lifecycle(hostname: string): FixedMock {
  return new FixedMock({ version: '1.2.3', build: 'b1', hostname });
}

describe('IdentityRepository', () => {
  test('[IDENTI-BUS-U01] the first time, creates server.json with a new id, the machine name and the network off', () => {
    const dir = tempDir();
    const identity = new IdentityRepository(
      new FsAdapter(dir),
      new ScriptedMock(INSTANT, ['s1']),
      new FixedMock(),
    );
    expect(identity.current()).toStrictEqual({ ok: true, value: created });
    expect(JSON.parse(readFileSync(join(dir, 'server.json'), 'utf8'))).toStrictEqual(created);
  });

  test('[IDENTI-BUS-U02] afterwards, reads the same identity without a new id', () => {
    const identity = new IdentityRepository(
      new FsAdapter(tempDir()),
      new ScriptedMock(INSTANT, ['s1']),
      new FixedMock(),
    );
    identity.current();
    expect(identity.current()).toStrictEqual({ ok: true, value: created });
  });

  test('[IDENTI-BUS-U03] a machine without a name is verbo, and a long name is cut at 80', () => {
    const unnamed = new IdentityRepository(
      new FsAdapter(tempDir()),
      new ScriptedMock(INSTANT, ['s1']),
      lifecycle(''),
    );
    const long = new IdentityRepository(
      new FsAdapter(tempDir()),
      new ScriptedMock(INSTANT, ['s1']),
      lifecycle('m'.repeat(100)),
    );
    expect(unnamed.current()).toStrictEqual({ ok: true, value: { ...created, name: 'verbo' } });
    expect(long.current()).toStrictEqual({
      ok: true,
      value: { ...created, name: 'm'.repeat(80) },
    });
  });

  test('[IDENTI-BUS-U04] writes the network and the TLS, keeping the rest', () => {
    const identity = new IdentityRepository(
      new FsAdapter(tempDir()),
      new ScriptedMock(INSTANT, ['s1']),
      new FixedMock(),
    );
    const network = { enabled: true, host: '100.64.0.1', port: 7421 };
    const tls = { cert: '/c.pem', key: '/k.pem' };
    expect(identity.network(network)).toStrictEqual({ ok: true, value: { ...created, network } });
    expect(identity.tls(tls)).toStrictEqual({ ok: true, value: { ...created, network, tls } });
    expect(identity.tls(null)).toStrictEqual({ ok: true, value: { ...created, network } });
    expect(identity.current()).toStrictEqual({ ok: true, value: { ...created, network } });
  });

  test('[IDENTI-BUS-U05] a file out of the schema is invalid-server, in every operation', () => {
    const documents = new FsAdapter(tempDir());
    documents.writeData('server.json', { ...created, version: 2 });
    const identity = new IdentityRepository(
      documents,
      new ScriptedMock(INSTANT, ['s1']),
      new FixedMock(),
    );
    const error = {
      code: 'invalid-server',
      message: 'server.json: version: Invalid input: expected 1',
    };
    expect(identity.current()).toStrictEqual({ ok: false, error });
    expect(identity.network(created.network)).toStrictEqual({ ok: false, error });
    expect(identity.tls(null)).toStrictEqual({ ok: false, error });
  });

  test('[IDENTI-BUS-U06] passes on a failure to read the file', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'server.json': broken });
    const identity = new IdentityRepository(
      documents,
      new ScriptedMock(INSTANT, ['s1']),
      new FixedMock(),
    );
    expect(identity.current()).toStrictEqual({ ok: false, error: broken });
  });

  test('[IDENTI-BUS-U07] passes on a failure to make the id or to know the machine, writing nothing', () => {
    const dir = tempDir();
    const noId = new IdentityRepository(
      new FsAdapter(dir),
      new ScriptedMock(INSTANT, [], { token: broken }),
      new FixedMock(),
    );
    const noMachine = new IdentityRepository(
      new FsAdapter(dir),
      new ScriptedMock(INSTANT, ['s1']),
      new FixedMock(undefined, { identity: broken }),
    );
    expect(noId.current()).toStrictEqual({ ok: false, error: broken });
    expect(noMachine.current()).toStrictEqual({ ok: false, error: broken });
    expect(new FsAdapter(dir).readData('server.json').ok).toBe(false);
  });
});
