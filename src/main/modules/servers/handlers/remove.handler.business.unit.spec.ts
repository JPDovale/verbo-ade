import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { ConnectService } from '../services/connect.service';
import { ListService } from '../services/list.service';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };

function handler(store: Store, link = new Link()): RemoveHandler {
  const profiles = new ProfilesRepository(store, new Keychain());
  return new RemoveHandler(
    new RemoveService(
      profiles,
      new ConnectService(profiles, link, new Launcher()),
      new ListService(profiles, link),
    ),
  );
}

describe('RemoveHandler', () => {
  test('[REMOVE-BUS-U01] forgets the server through the service', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'local', servers: [LOCAL, VM] },
    });
    const link = new Link({ status: ok({ state: 'offline', server: null, error: null }) });
    expect(await handler(store, link).handle({ id: 'srv-vm' })).toStrictEqual(
      ok({
        active: 'local',
        servers: [{ ...LOCAL, state: 'offline', info: null, error: null }],
      }),
    );
  });

  test('[REMOVE-BUS-U02] an unknown server is not-found', async () => {
    expect(await handler(new Store()).handle({ id: 'srv-x' })).toStrictEqual(
      fail({ code: 'not-found', message: 'Nenhum servidor com o id "srv-x".' }),
    );
  });
});
