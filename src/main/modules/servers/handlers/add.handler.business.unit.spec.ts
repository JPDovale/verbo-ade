import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { AddService } from '../services/add.service';
import { ListService } from '../services/list.service';
import { AddHandler } from './add.handler';

const INFO = { id: 'srv-vm', name: 'vm', version: '1.0.0', build: 'b1' };

function handler(link: Link, store = new Store()): AddHandler {
  const profiles = new ProfilesRepository(store, new Keychain());
  return new AddHandler(new AddService(profiles, link, new ListService(profiles, link)));
}

describe('AddHandler', () => {
  test('[ADD-BUS-U01] pairs with the server through the service', async () => {
    const link = new Link({ pair: ok({ token: 'tok-1', server: INFO }) });
    expect(
      await handler(link).handle({ name: 'VM', address: 'ws://vm:7420', code: '123' }),
    ).toStrictEqual(
      ok({
        active: 'local',
        servers: [
          {
            id: 'local',
            name: 'Esta máquina',
            address: null,
            state: 'offline',
            info: null,
            error: null,
          },
          {
            id: 'srv-vm',
            name: 'VM',
            address: 'ws://vm:7420',
            state: null,
            info: null,
            error: null,
          },
        ],
      }),
    );
    expect(link.calls).toStrictEqual([['pair', 'ws://vm:7420', '123']]);
  });

  test('[ADD-BUS-U02] the failure of the service comes back', async () => {
    const refused = fail({ code: 'invalid-code', message: 'Código inválido.' });
    expect(
      await handler(new Link({ pair: refused })).handle({
        name: 'VM',
        address: 'ws://vm',
        code: '1',
      }),
    ).toStrictEqual(refused);
  });
});
