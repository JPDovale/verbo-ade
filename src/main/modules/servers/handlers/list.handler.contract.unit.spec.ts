import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { serversContract } from '../../../../shared/contracts/servers.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const INFO = { id: 'srv-here', name: 'here', version: '1.0.0', build: 'b1' };

function handler(link: Link): ListHandler {
  return new ListHandler(
    new ListService(new ProfilesRepository(new Store(), new Keychain()), link),
  );
}

describe('ListHandler (contract)', () => {
  test('[LIST-CTR-U01] serves the list operation of the servers contract', () => {
    expect(handler(new Link()).contract).toBe(serversContract.list);
  });

  test('[LIST-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const link = new Link({ status: ok({ state: 'connected', server: INFO, error: null }) });
    expect(await dispatch(handler(link), {})).toStrictEqual(
      ok({ active: 'local', servers: [{ ...LOCAL, state: 'connected', info: INFO, error: null }] }),
    );
  });

  test('[LIST-CTR-U03] a server info out of the schema is refused as the output', async () => {
    const link = new Link({
      status: ok({ state: 'connected', server: { ...INFO, id: '' }, error: null }),
    });
    expect(await dispatch(handler(link), {})).toStrictEqual(
      fail({
        code: 'invalid-output',
        message: 'servers.0.info.id: Too small: expected string to have >=1 characters',
      }),
    );
  });
});
