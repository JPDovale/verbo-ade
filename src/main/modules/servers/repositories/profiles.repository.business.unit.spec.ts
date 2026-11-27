import { describe, expect, test } from 'vitest';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from './profiles.repository';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };

describe('ProfilesRepository', () => {
  test('[PROFIL-BUS-U01] without servers.json only this machine is known, and active', () => {
    expect(new ProfilesRepository(new Store(), new Keychain()).all()).toStrictEqual({
      ok: true,
      value: { version: 1, active: 'local', servers: [LOCAL] },
    });
  });

  test('[PROFIL-BUS-U02] reads servers.json as it is when it has this machine', () => {
    const file = { version: 1, active: 'srv-vm', servers: [LOCAL, VM] };
    const store = new Store({ 'servers.json': file });
    expect(new ProfilesRepository(store, new Keychain()).all()).toStrictEqual({
      ok: true,
      value: file,
    });
  });

  test('[PROFIL-BUS-U03] puts this machine first when servers.json lost it', () => {
    const store = new Store({ 'servers.json': { version: 1, active: 'srv-vm', servers: [VM] } });
    expect(new ProfilesRepository(store, new Keychain()).all()).toStrictEqual({
      ok: true,
      value: { version: 1, active: 'srv-vm', servers: [LOCAL, VM] },
    });
  });

  test('[PROFIL-BUS-U04] refuses a servers.json out of the schema', () => {
    const store = new Store({ 'servers.json': { version: 2, active: 'local', servers: [] } });
    expect(new ProfilesRepository(store, new Keychain()).all()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-servers',
        message: 'servers.json: version: Invalid input: expected 1',
      },
    });
  });

  test('[PROFIL-BUS-U05] a failure reading the store, other than not-found, comes back', () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    expect(new ProfilesRepository(store, new Keychain()).all()).toStrictEqual({
      ok: false,
      error: { code: 'invalid-json', message: 'quebrado' },
    });
  });

  test('[PROFIL-BUS-U06] saves the whole file in servers.json', () => {
    const store = new Store();
    const file = { version: 1 as const, active: 'local', servers: [LOCAL, VM] };
    expect(new ProfilesRepository(store, new Keychain()).save(file)).toStrictEqual({
      ok: true,
      value: file,
    });
    expect(store.contents()).toStrictEqual({ 'servers.json': file });
  });

  test('[PROFIL-BUS-U07] a failure saving comes back', () => {
    const store = new Store({}, { write: { code: 'disk-full', message: 'cheio' } });
    expect(
      new ProfilesRepository(store, new Keychain()).save({
        version: 1,
        active: 'local',
        servers: [LOCAL],
      }),
    ).toStrictEqual({ ok: false, error: { code: 'disk-full', message: 'cheio' } });
  });

  test('[PROFIL-BUS-U08] keeps the token of a server in the keychain, under a kebab-case name', () => {
    const keychain = new Keychain();
    const profiles = new ProfilesRepository(new Store(), keychain);
    expect(profiles.keep('Srv_VM.01', 'tok-1')).toStrictEqual({
      ok: true,
      value: 'server-srv-vm-01',
    });
    expect(keychain.contents()).toStrictEqual({ 'server-srv-vm-01': 'tok-1' });
    expect(profiles.token('Srv_VM.01')).toStrictEqual({ ok: true, value: 'tok-1' });
  });

  test('[PROFIL-BUS-U09] this machine has no token, nor a server without one kept', () => {
    const keychain = new Keychain({ 'server-local': 'nunca' });
    const profiles = new ProfilesRepository(new Store(), keychain);
    expect(profiles.token('local')).toStrictEqual({ ok: true, value: null });
    expect(profiles.token('srv-vm')).toStrictEqual({ ok: true, value: null });
  });

  test('[PROFIL-BUS-U10] a failure reading the keychain, other than not-found, comes back', () => {
    const keychain = new Keychain({}, { 'read:server-srv-vm': { code: 'locked', message: 'x' } });
    expect(new ProfilesRepository(new Store(), keychain).token('srv-vm')).toStrictEqual({
      ok: false,
      error: { code: 'locked', message: 'x' },
    });
  });

  test('[PROFIL-BUS-U11] forgets the token of a server', () => {
    const keychain = new Keychain({ 'server-srv-vm': 'tok-1', 'claude-main': 'sk' });
    expect(new ProfilesRepository(new Store(), keychain).forget('srv-vm')).toStrictEqual({
      ok: true,
      value: 'server-srv-vm',
    });
    expect(keychain.contents()).toStrictEqual({ 'claude-main': 'sk' });
  });
});
