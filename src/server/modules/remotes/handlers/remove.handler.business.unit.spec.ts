import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const roots: string[] = [];

const HOMELAB = { id: 'homelab', name: 'Homelab', host: 'homelab.local', user: 'ana', port: 2222 };
const BUILD = { id: 'build', name: 'Build', host: '10.0.0.7', user: null, port: null };

/** O handler numa pasta privada com duas máquinas ligadas, a lista dela e os avisos que saíram. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-remove-handler-'));
  roots.push(dir);
  const linked = new LinkedRepository(new FsAdapter(dir));
  linked.write([HOMELAB, BUILD]);
  const transport = new RecordedMock();
  return { linked, transport, handler: new RemoveHandler(new RemoveService(linked, transport)) };
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('RemoveHandler', () => {
  test('[REMO1-BUS-U01] takes the machine out through the service, and the clients are told', async () => {
    const { linked, transport, handler } = world();
    expect(await handler.handle({ id: 'homelab' })).toStrictEqual({
      ok: true,
      value: { id: 'homelab' },
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [BUILD] });
    expect(transport.published).toStrictEqual([{ name: 'remotes:changed', data: {} }]);
  });

  test('[REMO1-BUS-U02] an id that is not in the list comes back as not-found', async () => {
    const { linked, transport, handler } = world();
    expect(await handler.handle({ id: 'cloud' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhuma máquina remota com o id cloud.' },
    });
    expect(linked.all()).toStrictEqual({ ok: true, value: [HOMELAB, BUILD] });
    expect(transport.published).toStrictEqual([]);
  });
});
