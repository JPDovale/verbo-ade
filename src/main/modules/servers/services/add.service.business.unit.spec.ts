import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { AddService } from './add.service';
import { ListService } from './list.service';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM_INFO = { id: 'srv-vm', name: 'vm', version: '1.0.0', build: 'b1' };
const PAIRING = { name: 'VM', address: 'ws://vm:7420/', code: '123456' };

function add(store: Store, link: Link, keychain = new Keychain()): AddService {
  const profiles = new ProfilesRepository(store, keychain);
  return new AddService(profiles, link, new ListService(profiles, link));
}

describe('AddService', () => {
  test('[ADD0-BUS-U01] pairs, keeps the token and lists the server, keeping the active one', async () => {
    const store = new Store();
    const keychain = new Keychain();
    const link = new Link({ pair: ok({ token: 'tok-1', server: VM_INFO }) });
    expect(await add(store, link, keychain).execute(PAIRING)).toStrictEqual(
      ok({
        active: 'local',
        servers: [
          { ...LOCAL, state: 'offline', info: null, error: null },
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
    expect(link.calls).toStrictEqual([['pair', 'ws://vm:7420', '123456']]);
    expect(keychain.contents()).toStrictEqual({ 'server-srv-vm': 'tok-1' });
    expect(store.contents()).toStrictEqual({
      'servers.json': {
        version: 1,
        active: 'local',
        servers: [LOCAL, { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' }],
      },
    });
  });

  test('[ADD0-BUS-U02] pairing the same server again only swaps its name, address and token', async () => {
    const store = new Store({
      'servers.json': {
        version: 1,
        active: 'srv-vm',
        servers: [LOCAL, { id: 'srv-vm', name: 'Velha', address: 'ws://old:1' }],
      },
    });
    const keychain = new Keychain({ 'server-srv-vm': 'tok-0' });
    const link = new Link({ pair: ok({ token: 'tok-1', server: VM_INFO }) });
    await add(store, link, keychain).execute({ name: 'VM', address: 'wss://vm:7420', code: '9' });
    expect(store.contents()).toStrictEqual({
      'servers.json': {
        version: 1,
        active: 'srv-vm',
        servers: [LOCAL, { id: 'srv-vm', name: 'VM', address: 'wss://vm:7420' }],
      },
    });
    expect(keychain.contents()).toStrictEqual({ 'server-srv-vm': 'tok-1' });
  });

  test('[ADD0-BUS-U03] a server that calls itself local is not paired', async () => {
    const store = new Store();
    const keychain = new Keychain();
    const link = new Link({ pair: ok({ token: 't', server: { ...VM_INFO, id: 'local' } }) });
    expect(await add(store, link, keychain).execute(PAIRING)).toStrictEqual(
      fail({ code: 'invalid-server', message: 'Esse servidor não pode ser pareado.' }),
    );
    expect(store.contents()).toStrictEqual({});
    expect(keychain.contents()).toStrictEqual({});
  });

  test('[ADD0-BUS-U04] a refused pairing comes back and nothing is kept', async () => {
    const store = new Store();
    const refused = fail({ code: 'invalid-code', message: 'Código inválido.' });
    expect(await add(store, new Link({ pair: refused })).execute(PAIRING)).toStrictEqual(refused);
    expect(store.contents()).toStrictEqual({});
  });

  test('[ADD0-BUS-U05] a broken servers.json comes back before pairing', async () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    const link = new Link();
    expect(await add(store, link).execute(PAIRING)).toStrictEqual(
      fail({ code: 'invalid-json', message: 'quebrado' }),
    );
    expect(link.calls).toStrictEqual([]);
  });

  test('[ADD0-BUS-U06] a failure keeping the token leaves the list as it was', async () => {
    const store = new Store();
    const keychain = new Keychain({}, { 'save:server-srv-vm': { code: 'locked', message: 'x' } });
    const link = new Link({ pair: ok({ token: 'tok-1', server: VM_INFO }) });
    expect(await add(store, link, keychain).execute(PAIRING)).toStrictEqual(
      fail({ code: 'locked', message: 'x' }),
    );
    expect(store.contents()).toStrictEqual({});
  });

  test('[ADD0-BUS-U07] a failure saving the list comes back', async () => {
    const store = new Store({}, { write: { code: 'disk-full', message: 'cheio' } });
    const link = new Link({ pair: ok({ token: 'tok-1', server: VM_INFO }) });
    expect(await add(store, link).execute(PAIRING)).toStrictEqual(
      fail({ code: 'disk-full', message: 'cheio' }),
    );
  });
});
