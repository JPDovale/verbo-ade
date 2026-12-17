import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { ReadOnlyMock } from '../../../shared/providers/documents/mocks/read-only.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { RemoveService } from './remove.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-remove-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const HOMELAB = { id: 'homelab', name: 'Homelab', host: 'homelab.local', user: 'ana', port: 2222 };
const BUILD = { id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null };
const CLOUD = { id: 'cloud', name: 'Cloud', host: 'cloud', user: null, port: null };

/** A pasta privada com as três máquinas ligadas. */
function linkedFolder(): string {
  const dir = folder();
  new LinkedRepository(new FsAdapter(dir)).write([HOMELAB, BUILD, CLOUD]);
  return dir;
}

describe('RemoveService', () => {
  test('[REMO4-BUS-U01] takes the machine out of the list, keeps the others in order and tells the clients', () => {
    const linked = new LinkedRepository(new FsAdapter(linkedFolder()));
    const transport = new RecordedMock();
    expect(new RemoveService(linked, transport).execute('build')).toStrictEqual({
      ok: true,
      value: 'build',
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [HOMELAB, CLOUD] });
    expect(transport.published).toStrictEqual([{ name: 'remotes:changed', data: {} }]);
  });

  test('[REMO4-BUS-U02] an id that is not in the list is not-found, and nothing changes', () => {
    const linked = new LinkedRepository(new FsAdapter(linkedFolder()));
    const transport = new RecordedMock();
    expect(new RemoveService(linked, transport).execute('local')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhuma máquina remota com o id local.' },
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [HOMELAB, BUILD, CLOUD] });
    expect(transport.published).toStrictEqual([]);
  });

  test('[REMO4-BUS-U03] a list that cannot be read comes back as the error, and nobody is told', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const transport = new RecordedMock();
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), { 'remotes.yaml': error }),
    );
    expect(new RemoveService(linked, transport).execute('build')).toStrictEqual({
      ok: false,
      error,
    });
    expect(transport.published).toStrictEqual([]);
  });

  test('[REMO4-BUS-U04] a write that fails comes back as the error, the machine stays and nobody is told', () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const transport = new RecordedMock();
    const linked = new LinkedRepository(new ReadOnlyMock(new FsAdapter(linkedFolder()), error));
    expect(new RemoveService(linked, transport).execute('build')).toStrictEqual({
      ok: false,
      error,
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [HOMELAB, BUILD, CLOUD] });
    expect(transport.published).toStrictEqual([]);
  });
});
