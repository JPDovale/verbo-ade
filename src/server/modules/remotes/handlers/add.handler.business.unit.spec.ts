import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LinkedRepository } from '../repositories/linked.repository';
import { AddService } from '../services/add.service';
import { AddHandler } from './add.handler';

const roots: string[] = [];

/** O handler numa pasta privada vazia, a lista dela e os avisos que saíram. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-add-handler-'));
  roots.push(dir);
  const linked = new LinkedRepository(new FsAdapter(dir));
  const transport = new RecordedMock();
  return { linked, transport, handler: new AddHandler(new AddService(linked, transport)) };
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('AddHandler', () => {
  test('[ADD-BUS-U01] links the machine through the service: it is saved and the clients are told', async () => {
    const { linked, transport, handler } = world();
    const remote = { id: 'meu-servidor', name: 'Meu servidor', host: 'srv', user: 'ana', port: 22 };
    expect(
      await handler.handle({ name: 'Meu servidor', host: 'srv', user: 'ana', port: 22 }),
    ).toStrictEqual({ ok: true, value: remote });
    expect(linked.all()).toStrictEqual({ ok: true, value: [remote] });
    expect(transport.published).toStrictEqual([{ name: 'remotes:changed', data: {} }]);
  });

  test('[ADD-BUS-U02] an address already linked comes back as the refusal of the service', async () => {
    const { linked, handler } = world();
    await handler.handle({ name: 'Meu servidor', host: 'srv', user: null, port: null });
    expect(
      await handler.handle({ name: 'De novo', host: 'srv', user: null, port: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'already-linked',
        message: 'Esse endereço já está ligado, como Meu servidor.',
      },
    });
    expect(linked.all()).toStrictEqual({
      ok: true,
      value: [{ id: 'meu-servidor', name: 'Meu servidor', host: 'srv', user: null, port: null }],
    });
  });
});
