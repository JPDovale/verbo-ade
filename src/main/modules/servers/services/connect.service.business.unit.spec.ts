import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { MemoryMock as Keychain } from '../../../shared/providers/keychain/mocks/memory.mock';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { MemoryMock as Store } from '../../../shared/providers/store/mocks/memory.mock';
import { ProfilesRepository } from '../repositories/profiles.repository';
import { ConnectService } from './connect.service';

const LOCAL = { id: 'local', name: 'Esta máquina', address: null };
const VM = { id: 'srv-vm', name: 'VM', address: 'ws://vm:7420' };
const HERE = { id: 'srv-here', name: 'here', version: '1.0.0', build: 'b1' };
const NEWER = { id: 'srv-here', name: 'here', version: '1.1.0', build: 'b2' };
const LOCAL_ONLY = { version: 1, active: 'local', servers: [LOCAL] };
const OFFLINE = fail({ code: 'server-offline', message: 'Fora do ar.' });

function connect(
  link: Link,
  launcher = new Launcher(),
  store = new Store({ 'servers.json': LOCAL_ONLY }),
  keychain = new Keychain(),
): ConnectService {
  return new ConnectService(new ProfilesRepository(store, keychain), link, launcher);
}

describe('ConnectService', () => {
  test('[CONNEC-BUS-U01] a remote active server is connected with its address and token', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'srv-vm', servers: [LOCAL, VM] },
    });
    const link = new Link({ connects: [ok(HERE)] });
    const launcher = new Launcher();
    const keychain = new Keychain({ 'server-srv-vm': 'tok-1' });
    expect(await connect(link, launcher, store, keychain).execute()).toStrictEqual(ok(HERE));
    expect(link.calls).toStrictEqual([['connect', { address: 'ws://vm:7420', token: 'tok-1' }]]);
    expect(launcher.calls).toStrictEqual([]);
  });

  test('[CONNEC-BUS-U02] a broken servers.json comes back as the failure', async () => {
    const store = new Store({}, { read: { code: 'invalid-json', message: 'quebrado' } });
    expect(await connect(new Link(), new Launcher(), store).execute()).toStrictEqual(
      fail({ code: 'invalid-json', message: 'quebrado' }),
    );
  });

  test('[CONNEC-BUS-U03] an active server that is not in the list is not-found', async () => {
    const store = new Store({ 'servers.json': { version: 1, active: 'srv-x', servers: [LOCAL] } });
    expect(await connect(new Link(), new Launcher(), store).execute()).toStrictEqual(
      fail({ code: 'not-found', message: 'O servidor ativo não existe.' }),
    );
  });

  test('[CONNEC-BUS-U04] a failure reading the token comes back and nothing connects', async () => {
    const store = new Store({
      'servers.json': { version: 1, active: 'srv-vm', servers: [LOCAL, VM] },
    });
    const keychain = new Keychain({}, { 'read:server-srv-vm': { code: 'locked', message: 'x' } });
    const link = new Link();
    expect(await connect(link, new Launcher(), store, keychain).execute()).toStrictEqual(
      fail({ code: 'locked', message: 'x' }),
    );
    expect(link.calls).toStrictEqual([]);
  });

  test('[CONNEC-BUS-U05] this machine running the same build is just connected', async () => {
    const link = new Link({ connects: [ok(HERE)] });
    const launcher = new Launcher({ build: ok('b1') });
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(HERE));
    expect(link.calls).toStrictEqual([['connect', { address: null, token: null }]]);
    expect(launcher.calls).toStrictEqual(['build']);
  });

  test('[CONNEC-BUS-U06] this machine running an older build is restarted and connected again', async () => {
    const link = new Link({
      connects: [ok(HERE), ok(NEWER)],
      replies: { 'host:restart': [ok({ restarting: true })] },
    });
    expect(await connect(link, new Launcher({ build: ok('b2') })).execute()).toStrictEqual(
      ok(NEWER),
    );
    expect(link.calls).toStrictEqual([
      ['connect', { address: null, token: null }],
      ['call', 'host:restart', {}],
      ['connect', { address: null, token: null }],
    ]);
  });

  test('[CONNEC-BUS-U07] a busy server that does not restart keeps the older build', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: false })] },
    });
    expect(await connect(link, new Launcher({ build: ok('b2') })).execute()).toStrictEqual(
      ok(HERE),
    );
    expect(link.calls).toStrictEqual([
      ['connect', { address: null, token: null }],
      ['call', 'host:restart', {}],
    ]);
  });

  test('[CONNEC-BUS-U08] a failed restart, or an odd answer to it, keeps the server connected', async () => {
    const failed = new Link({ connects: [ok(HERE)] });
    const odd = new Link({ connects: [ok(HERE)], replies: { 'host:restart': [ok('sim')] } });
    const empty = new Link({ connects: [ok(HERE)], replies: { 'host:restart': [ok(null)] } });
    const launcher = new Launcher({ build: ok('b2') });
    expect(await connect(failed, launcher).execute()).toStrictEqual(ok(HERE));
    expect(await connect(odd, launcher).execute()).toStrictEqual(ok(HERE));
    expect(await connect(empty, launcher).execute()).toStrictEqual(ok(HERE));
  });

  test('[CONNEC-BUS-U09] without knowing its own build nothing is restarted', async () => {
    const link = new Link({ connects: [ok(HERE)] });
    const launcher = new Launcher({ build: fail({ code: 'build-unknown', message: 'x' }) });
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(HERE));
    expect(link.calls).toStrictEqual([['connect', { address: null, token: null }]]);
  });

  test('[CONNEC-BUS-U10] a refusal of this machine comes back without launching anything', async () => {
    const refused = fail({ code: 'protocol-mismatch', message: 'x' });
    const launcher = new Launcher();
    expect(await connect(new Link({ connects: [refused] }), launcher).execute()).toStrictEqual(
      refused,
    );
    expect(launcher.calls).toStrictEqual([]);
  });

  test('[CONNEC-BUS-U11] this machine offline gets the service installed and waits for it', async () => {
    const link = new Link({
      replies: { 'host:status': [ok({})] },
      status: ok({ state: 'connected', server: HERE, error: null }),
    });
    const launcher = new Launcher();
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(HERE));
    expect(launcher.calls).toStrictEqual(['install', 'build']);
    expect(link.calls).toStrictEqual([
      ['connect', { address: null, token: null }],
      ['call', 'host:status', {}],
    ]);
  });

  test('[CONNEC-BUS-U12] without the service the server is started loose', async () => {
    const link = new Link({
      replies: { 'host:status': [ok({})] },
      status: ok({ state: 'connected', server: HERE, error: null }),
    });
    const launcher = new Launcher({ install: fail({ code: 'unmanaged', message: 'dev' }) });
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(HERE));
    expect(launcher.calls).toStrictEqual(['install', 'start', 'build']);
  });

  test('[CONNEC-BUS-U13] a server that never answers comes back as the failure of the call', async () => {
    const link = new Link({ replies: { 'host:status': [OFFLINE] } });
    expect(await connect(link).execute()).toStrictEqual(OFFLINE);
  });

  test('[CONNEC-BUS-U14] answering without a server in the link is server-offline', async () => {
    const link = new Link({
      replies: { 'host:status': [ok({})] },
      status: ok({ state: 'connecting', server: null, error: null }),
    });
    expect(await connect(link).execute()).toStrictEqual(
      fail({ code: 'server-offline', message: 'O servidor desta máquina não subiu.' }),
    );
  });

  test('[CONNEC-BUS-U15] a failure reading the link comes back', async () => {
    const link = new Link({
      replies: { 'host:status': [ok({})] },
      status: fail({ code: 'boom', message: 'b' }),
    });
    expect(await connect(link).execute()).toStrictEqual(fail({ code: 'boom', message: 'b' }));
  });
});
