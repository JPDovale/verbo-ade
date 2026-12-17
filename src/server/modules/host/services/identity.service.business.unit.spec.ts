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
import { IdentityService } from './identity.service';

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

describe('IdentityService', () => {
  test('[IDEN0-BUS-U01] answers the id and the name of server.json with what is running', () => {
    const lifecycle = new FixedMock({
      version: '2.0.0',
      build: 'abc',
      hostname: 'outra',
      releases: null,
      root: null,
    });
    expect(new IdentityService(identityOf(), lifecycle).execute()).toStrictEqual({
      ok: true,
      value: { id: 's1', name: 'maquina', version: '2.0.0', build: 'abc' },
    });
  });

  test('[IDEN0-BUS-U02] passes on a failure to read server.json or to know what is running', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'server.json': broken });
    const failing = new FixedMock(undefined, { identity: broken });
    expect(new IdentityService(identityOf(documents), new FixedMock()).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
    const identity = identityOf();
    identity.current();
    expect(new IdentityService(identity, failing).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
