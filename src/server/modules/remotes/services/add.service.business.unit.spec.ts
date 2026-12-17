import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { ReadOnlyMock } from '../../../shared/providers/documents/mocks/read-only.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { AddService } from './add.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-add-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A lista numa pasta privada vazia, o transporte que anota os avisos e o serviço. */
function world() {
  const linked = new LinkedRepository(new FsAdapter(folder()));
  const transport = new RecordedMock();
  return { linked, transport, service: new AddService(linked, transport) };
}

const CHANGED = [{ name: 'remotes:changed', data: {} }];

describe('AddService', () => {
  test('[ADD0-BUS-U01] links the machine with an id out of the name, saves it and tells the clients', () => {
    const { linked, transport, service } = world();
    const remote = {
      id: 'servidor-sao-paulo',
      name: 'Servidor São Paulo',
      host: 'sp.example.com',
      user: 'ana',
      port: 2222,
    };
    expect(
      service.execute({
        name: 'Servidor São Paulo',
        host: 'sp.example.com',
        user: 'ana',
        port: 2222,
      }),
    ).toStrictEqual({ ok: true, value: remote });
    expect(linked.all()).toStrictEqual({ ok: true, value: [remote] });
    expect(transport.published).toStrictEqual(CHANGED);
  });

  test('[ADD0-BUS-U02] a machine goes to the end of the list, and an id already taken gets -2, then -3', () => {
    const { linked, service } = world();
    service.execute({ name: 'Build', host: 'a.local', user: null, port: null });
    expect(
      service.execute({ name: 'build', host: 'b.local', user: null, port: null }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'build-2', name: 'build', host: 'b.local', user: null, port: null },
    });
    expect(
      service.execute({ name: 'BUILD!', host: 'c.local', user: null, port: null }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'build-3', name: 'BUILD!', host: 'c.local', user: null, port: null },
    });
    expect(linked.all()).toStrictEqual({
      ok: true,
      value: [
        { id: 'build', name: 'Build', host: 'a.local', user: null, port: null },
        { id: 'build-2', name: 'build', host: 'b.local', user: null, port: null },
        { id: 'build-3', name: 'BUILD!', host: 'c.local', user: null, port: null },
      ],
    });
  });

  test('[ADD0-BUS-U03] the id is never the one of the local machine', () => {
    const { service } = world();
    expect(
      service.execute({ name: 'Local', host: 'outra.local', user: null, port: null }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'local-2', name: 'Local', host: 'outra.local', user: null, port: null },
    });
  });

  test('[ADD0-BUS-U04] a name with no letter or digit still gets an id', () => {
    const { service } = world();
    expect(service.execute({ name: '★', host: 'a.local', user: null, port: null })).toStrictEqual({
      ok: true,
      value: { id: 'maquina', name: '★', host: 'a.local', user: null, port: null },
    });
    expect(service.execute({ name: '!!!', host: 'b.local', user: null, port: null })).toStrictEqual(
      {
        ok: true,
        value: { id: 'maquina-2', name: '!!!', host: 'b.local', user: null, port: null },
      },
    );
  });

  test('[ADD0-BUS-U05] refuses an address already linked, saving nothing and telling nobody', () => {
    const { linked, transport, service } = world();
    const homelab = { id: 'homelab', name: 'Homelab', host: 'h.local', user: 'ana', port: 22 };
    linked.write([homelab]);
    expect(
      service.execute({ name: 'Outra', host: 'h.local', user: 'ana', port: 22 }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'already-linked', message: 'Esse endereço já está ligado, como Homelab.' },
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [homelab] });
    expect(transport.published).toStrictEqual([]);
  });

  test('[ADD0-BUS-U06] the same machine with another user or another port is another address', () => {
    const { linked, service } = world();
    linked.write([{ id: 'homelab', name: 'Homelab', host: 'h.local', user: 'ana', port: 22 }]);
    expect(
      service.execute({ name: 'Homelab', host: 'h.local', user: 'bia', port: 22 }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'homelab-2', name: 'Homelab', host: 'h.local', user: 'bia', port: 22 },
    });
    expect(
      service.execute({ name: 'Homelab', host: 'h.local', user: 'ana', port: null }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'homelab-3', name: 'Homelab', host: 'h.local', user: 'ana', port: null },
    });
  });

  test('[ADD0-BUS-U07] a list that cannot be read comes back as the error, and nobody is told', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const transport = new RecordedMock();
    const linked = new LinkedRepository(
      new FaultyMock(new FsAdapter(folder()), { 'remotes.yaml': error }),
    );
    expect(
      new AddService(linked, transport).execute({
        name: 'Build',
        host: 'a.local',
        user: null,
        port: null,
      }),
    ).toStrictEqual({ ok: false, error });
    expect(transport.published).toStrictEqual([]);
  });

  test('[ADD0-BUS-U08] a write that fails comes back as the error, and nobody is told', () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const transport = new RecordedMock();
    const linked = new LinkedRepository(new ReadOnlyMock(new FsAdapter(folder()), error));
    expect(
      new AddService(linked, transport).execute({
        name: 'Build',
        host: 'a.local',
        user: null,
        port: null,
      }),
    ).toStrictEqual({ ok: false, error });
    expect(transport.published).toStrictEqual([]);
  });
});
