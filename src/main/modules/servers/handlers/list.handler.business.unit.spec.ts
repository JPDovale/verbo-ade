import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };

function handler(store: Store, link = new Link()): ListHandler {
  return new ListHandler(new ListService(new ProfilesRepository(store, new Keychain()), link));
}

describe('ListHandler', () => {
  test('[LIST-BUS-U01] lists the known servers through the service', async () => {
    const link = new Link({ status: ok({ state: 'connecting', server: null, error: null }) });
    expect(await handler(new Store(), link).handle({})).toStrictEqual(
      ok({
        active: 'local',
        servers: [{ ...LOCAL, state: 'connecting', info: null, error: null }],
      }),
    );
  });

  test('[LIST-BUS-U02] the failure of the service comes back', async () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    expect(await handler(store).handle({})).toStrictEqual(
      fail({ code: 'invalid-json', message: 'quebrado' }),
    );
  });
});
