import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { ConnectService } from './connect.service';
import { ListService } from './list.service';
import { SelectService } from './select.service';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };
const INFO = { id: 'srv-vm', name: 'vm', version: '1.0.0', build: 'b1' };

function select(store: Store, link: Link, keychain = new Keychain()): SelectService {
  const profiles = new ProfilesRepository(store, keychain);
  return new SelectService(
    profiles,
    new ConnectService(profiles, link, new Launcher()),
    new ListService(profiles, link),
  );
}

describe('SelectService', () => {
  test('[SELE0-BUS-U01] saves the new active server, connects to it and lists', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'local', servers: [LOCAL, VM] },
    });
    const link = new Link({ connects: [ok(INFO)] });
    const keychain = new Keychain({ 'server-srv-vm': 'tok-1' });
    expect(await select(store, link, keychain).execute('srv-vm')).toStrictEqual({
      ok: true,
      value: {
        active: 'srv-vm',
        servers: [
          { ...LOCAL, state: null, info: null, error: null },
          { ...VM, state: 'connected', info: INFO, error: null },
        ],
      },
    });
    expect(store.contents()).toStrictEqual({
      'servers.json': { version: 1, active: 'srv-vm', servers: [LOCAL, VM] },
    });
    expect(link.calls).toStrictEqual([['connect', { address: 'ws://vm:7420', token: 'tok-1' }]]);
  });

  test('[SELE0-BUS-U02] not connecting does not undo the switch', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'local', servers: [LOCAL, VM] },
    });
    expect(await select(store, new Link()).execute('srv-vm')).toStrictEqual({
      ok: true,
      value: {
        active: 'srv-vm',
        servers: [
          { ...LOCAL, state: null, info: null, error: null },
          { ...VM, state: 'offline', info: null, error: 'Fora do ar.' },
        ],
      },
    });
  });

  test('[SELE0-BUS-U03] an unknown server is not-found and nothing is saved', async () => {
    const store = new Store();
    const link = new Link();
    expect(await select(store, link).execute('srv-x')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhum servidor com o id "srv-x".' },
    });
    expect(store.contents()).toStrictEqual({});
    expect(link.calls).toStrictEqual([]);
  });

  test('[SELE0-BUS-U04] a broken servers.json comes back as the failure', async () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    expect(await select(store, new Link()).execute('local')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-json', message: 'quebrado' },
    });
  });

  test('[SELE0-BUS-U05] a failure saving comes back and nothing connects', async () => {
    const store = new Store({}, { write: { code: 'disk-full', message: 'cheio' } });
    const link = new Link();
    expect(await select(store, link).execute('local')).toStrictEqual({
      ok: false,
      error: { code: 'disk-full', message: 'cheio' },
    });
    expect(link.calls).toStrictEqual([]);
  });
});
