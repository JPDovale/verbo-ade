import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { serversContract } from '../../../../shared/contracts/servers.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ConnectService } from '../services/connect.service';
import { ListService } from '../services/list.service';
import { SelectService } from '../services/select.service';
import { SelectHandler } from './select.handler';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };

function handler(store: Store, link = new Link()): SelectHandler {
  const profiles = new ProfilesRepository(store, new Keychain());
  return new SelectHandler(
    new SelectService(
      profiles,
      new ConnectService(profiles, link, new Launcher()),
      new ListService(profiles, link),
    ),
  );
}

describe('SelectHandler (contract)', () => {
  test('[SELECT-CTR-U01] serves the select operation of the servers contract', () => {
    expect(handler(new Store()).contract).toBe(serversContract.select);
  });

  test('[SELECT-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'local', servers: [LOCAL, VM] },
    });
    const link = new Link({ status: ok({ state: 'offline', server: null, error: null }) });
    expect(await dispatch(handler(store, link), { id: 'srv-vm' })).toStrictEqual(
      ok({
        active: 'srv-vm',
        servers: [
          { ...LOCAL, state: null, info: null, error: null },
          { ...VM, state: 'offline', info: null, error: null },
        ],
      }),
    );
  });

  test('[SELECT-CTR-U03] a failure of the service passes through the IPC as it is', async () => {
    expect(await dispatch(handler(new Store()), { id: 'srv-x' })).toStrictEqual(
      fail({ code: 'not-found', message: 'Nenhum servidor com o id "srv-x".' }),
    );
  });
});
