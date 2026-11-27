import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { ListService } from './list.service';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };
const INFO = { id: 'srv-vm', name: 'vm', version: '1.0.0', build: 'b1' };

function profiles(store: Store): ProfilesRepository {
  return new ProfilesRepository(store, new Keychain());
}

describe('ListService', () => {
  test('[LIST0-BUS-U01] the active server carries the state of the link, the others none', () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'srv-vm', servers: [LOCAL, VM] },
    });
    const link = new Link({ status: ok({ state: 'connected', server: INFO, error: null }) });
    expect(new ListService(profiles(store), link).execute()).toStrictEqual({
      ok: true,
      value: {
        active: 'srv-vm',
        servers: [
          { ...LOCAL, state: null, info: null, error: null },
          { ...VM, state: 'connected', info: INFO, error: null },
        ],
      },
    });
  });

  test('[LIST0-BUS-U02] an offline link shows its error on the active server', () => {
    const link = new Link({ status: ok({ state: 'offline', server: null, error: 'caiu' }) });
    expect(new ListService(profiles(new Store()), link).execute()).toStrictEqual({
      ok: true,
      value: {
        active: 'local',
        servers: [{ ...LOCAL, state: 'offline', info: null, error: 'caiu' }],
      },
    });
  });

  test('[LIST0-BUS-U03] a broken servers.json comes back as the failure', () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    expect(new ListService(profiles(store), new Link()).execute()).toStrictEqual({
      ok: false,
      error: { code: 'invalid-json', message: 'quebrado' },
    });
  });

  test('[LIST0-BUS-U04] a failure reading the link comes back', () => {
    const link = new Link({ status: { ok: false, error: { code: 'boom', message: 'b' } } });
    expect(new ListService(profiles(new Store()), link).execute()).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
  });
});
