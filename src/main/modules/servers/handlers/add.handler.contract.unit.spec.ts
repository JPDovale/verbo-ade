import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { serversContract } from '../../../../shared/contracts/servers.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { AddService } from '../services/add.service';
import { ListService } from '../services/list.service';
import { AddHandler } from './add.handler';

const INFO = { id: 'srv-vm', name: 'vm', version: '1.0.0', build: 'b1' };

function handler(link: Link): AddHandler {
  const profiles = new ProfilesRepository(new Store(), new Keychain());
  return new AddHandler(new AddService(profiles, link, new ListService(profiles, link)));
}

describe('AddHandler (contract)', () => {
  test('[ADD-CTR-U01] serves the add operation of the servers contract', () => {
    expect(handler(new Link()).contract).toBe(serversContract.add);
  });

  test('[ADD-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const link = new Link({ pair: ok({ token: 'tok-1', server: INFO }) });
    expect(
      await dispatch(handler(link), { name: ' VM ', address: ' wss://vm:7420/ ', code: ' 12 ' }),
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
            address: 'wss://vm:7420',
            state: null,
            info: null,
            error: null,
          },
        ],
      }),
    );
    expect(link.calls).toStrictEqual([['pair', 'wss://vm:7420', '12']]);
  });

  test('[ADD-CTR-U03] a failure of the service passes through the IPC as it is', async () => {
    expect(
      await dispatch(handler(new Link()), { name: 'VM', address: 'ws://vm', code: '1' }),
    ).toStrictEqual(fail({ code: 'server-offline', message: 'Fora do ar.' }));
  });
});
