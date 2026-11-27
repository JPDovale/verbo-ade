import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { ConnectService } from './connect.service';
import { ListService } from './list.service';
import { RemoveService } from './remove.service';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };
const PI = { id: 'srv-pi', name: 'Pi', address: 'ws://pi:7420' };
const HERE = { id: 'srv-here', name: 'here', version: '1.0.0', build: 'b1' };

function remove(store: Store, link: Link, keychain: Keychain): RemoveService {
  const profiles = new ProfilesRepository(store, keychain);
  return new RemoveService(
    profiles,
    new ConnectService(profiles, link, new Launcher()),
    new ListService(profiles, link),
  );
}

describe('RemoveService', () => {
  test('[REMO0-BUS-U01] forgets a server that is not active, and its token, without reconnecting', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'srv-pi', servers: [LOCAL, VM, PI] },
    });
    const keychain = new Keychain({ 'server-srv-vm': 'tok-1', 'server-srv-pi': 'tok-2' });
    const link = new Link({ status: ok({ state: 'connected', server: null, error: null }) });
    expect(await remove(store, link, keychain).execute('srv-vm')).toStrictEqual({
      ok: true,
      value: {
        active: 'srv-pi',
        servers: [
          { ...LOCAL, state: null, info: null, error: null },
          { ...PI, state: 'connected', info: null, error: null },
        ],
      },
    });
    expect(keychain.contents()).toStrictEqual({ 'server-srv-pi': 'tok-2' });
    expect(link.calls).toStrictEqual([]);
  });

  test('[REMO0-BUS-U02] forgetting the active server goes back to this machine and connects', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'srv-vm', servers: [LOCAL, VM] },
    });
    const link = new Link({ connects: [ok(HERE)] });
    expect(await remove(store, link, new Keychain()).execute('srv-vm')).toStrictEqual({
      ok: true,
      value: {
        active: 'local',
        servers: [{ ...LOCAL, state: 'connected', info: HERE, error: null }],
      },
    });
    expect(store.contents()).toStrictEqual({
      'servers.json': { version: 1, active: 'local', servers: [LOCAL] },
    });
    expect(link.calls).toStrictEqual([['connect', { address: null, token: null }]]);
  });

  test('[REMO0-BUS-U03] this machine never leaves the list', async () => {
    const store = new Store();
    expect(await remove(store, new Link(), new Keychain()).execute('local')).toStrictEqual({
      ok: false,
      error: { code: 'local-server', message: 'O servidor desta máquina não sai da lista.' },
    });
    expect(store.contents()).toStrictEqual({});
  });

  test('[REMO0-BUS-U04] an unknown server is not-found', async () => {
    expect(await remove(new Store(), new Link(), new Keychain()).execute('srv-x')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhum servidor com o id "srv-x".' },
    });
  });

  test('[REMO0-BUS-U05] a broken servers.json comes back as the failure', async () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    expect(await remove(store, new Link(), new Keychain()).execute('srv-vm')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-json', message: 'quebrado' },
    });
  });

  test('[REMO0-BUS-U06] a failure forgetting the token keeps the server in the list', async () => {
    const file = { version: 1, active: 'local', servers: [LOCAL, VM] };
    const store = new Store({ 'servers.json': file });
    const keychain = new Keychain({}, { 'remove:server-srv-vm': { code: 'locked', message: 'x' } });
    expect(await remove(store, new Link(), keychain).execute('srv-vm')).toStrictEqual({
      ok: false,
      error: { code: 'locked', message: 'x' },
    });
    expect(store.contents()).toStrictEqual({ 'servers.json': file });
  });

  test('[REMO0-BUS-U07] a failure saving comes back and nothing connects', async () => {
    const store = new Store(
      { 'servers.json': { version: 1, active: 'srv-vm', servers: [LOCAL, VM] } },
      { write: { code: 'disk-full', message: 'cheio' } },
    );
    const link = new Link();
    expect(await remove(store, link, new Keychain()).execute('srv-vm')).toStrictEqual({
      ok: false,
      error: { code: 'disk-full', message: 'cheio' },
    });
    expect(link.calls).toStrictEqual([]);
  });
});
