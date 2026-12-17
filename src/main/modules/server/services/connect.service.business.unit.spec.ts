import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Launcher } from '../../../shared/providers/launcher/mocks/scripted.mock';
import { ScriptedMock as Link } from '../../../shared/providers/link/mocks/scripted.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { ConnectService } from './connect.service';

const HERE = { id: 'srv-here', name: 'here', version: '1.0.0', build: 'b1' };
const NEWER = { id: 'srv-here', name: 'here', version: '1.1.0', build: 'b2' };
const OFFLINE = fail({ code: 'server-offline', message: 'Fora do ar.' });
/** O teto da espera pela saída do servidor que aceitou reiniciar (o sinal é a conexão cair). */
const LEAVE_CAP = 10_000;
/**
 * O relógio em que o teto da saída nunca acaba: com a queda chegando, o fluxo só termina se a espera
 * pela saída acabou pela queda, não pelo teto.
 */
function leaving(): EndlessMock {
  return new EndlessMock([LEAVE_CAP]);
}
const COMING = ok({ state: 'connecting' as const, server: null, error: null });
const BACK_HERE = ok({ state: 'connected' as const, server: HERE, error: null });
const BACK_NEWER = ok({ state: 'connected' as const, server: NEWER, error: null });

function connect(link: Link, launcher = new Launcher(), timer = new InstantMock()): ConnectService {
  return new ConnectService(link, launcher, timer);
}

describe('ConnectService', () => {
  test('[CONNEC-BUS-U05] this machine running the same build is just connected', async () => {
    const link = new Link({ connects: [ok(HERE)] });
    const launcher = new Launcher({ build: ok('b1') });
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(HERE));
    expect(link.calls).toStrictEqual([['connect']]);
    expect(launcher.calls).toStrictEqual(['build']);
  });

  test('[CONNEC-BUS-U06] this machine running an older build is restarted and connected again', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: true })], 'host:status': [ok({})] },
      drops: [ok(true)],
      status: ok({ state: 'connected', server: NEWER, error: null }),
    });
    const timer = leaving();
    expect(await connect(link, new Launcher({ build: ok('b2') }), timer).execute()).toStrictEqual(
      ok(NEWER),
    );
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U07] a busy server is asked again every minute until the call fails', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: false }), ok({ restarting: false })] },
    });
    const timer = new InstantMock();
    expect(await connect(link, new Launcher({ build: ok('b2') }), timer).execute()).toStrictEqual(
      ok(HERE),
    );
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['call', 'host:restart', {}],
      ['call', 'host:restart', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([60_000, 60_000]);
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
    expect(link.calls).toStrictEqual([['connect']]);
  });

  test('[CONNEC-BUS-U10] a refusal other than the protocol comes back without launching anything', async () => {
    const refused = fail({ code: 'hello-timeout', message: 'x' });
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
    expect(link.calls).toStrictEqual([['connect'], ['call', 'host:status', {}]]);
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
    expect(link.calls).toStrictEqual([['connect'], ['call', 'host:status', {}]]);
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

  test('[CONNEC-BUS-U16] a busy server is restarted as soon as it accepts', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: {
        'host:restart': [ok({ restarting: false }), ok({ restarting: true })],
        'host:status': [ok({})],
      },
      drops: [ok(true)],
      status: BACK_NEWER,
    });
    const timer = leaving();
    expect(await connect(link, new Launcher({ build: ok('b2') }), timer).execute()).toStrictEqual(
      ok(NEWER),
    );
    expect(timer.sleeps).toStrictEqual([60_000, LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U17] a server back with the same code gets the service of this app installed', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: true })], 'host:status': [ok({}), ok({})] },
      drops: [ok(true), ok(true)],
      states: [BACK_HERE, BACK_NEWER],
    });
    const launcher = new Launcher({ build: ok('b2') });
    const timer = leaving();
    expect(await connect(link, launcher, timer).execute()).toStrictEqual(ok(NEWER));
    expect(launcher.calls).toStrictEqual(['build', 'install']);
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
      ['dropped'],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP, LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U18] when that install fails the server that came back stays', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: true })], 'host:status': [ok({})] },
      drops: [ok(true)],
      states: [BACK_HERE],
    });
    const launcher = new Launcher({
      build: ok('b2'),
      install: fail({ code: 'install-failed', message: 'x' }),
    });
    const timer = leaving();
    expect(await connect(link, launcher, timer).execute()).toStrictEqual(ok(HERE));
    expect(launcher.calls).toStrictEqual(['build', 'install']);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U19] a server speaking another protocol is replaced by the service of this app', async () => {
    const link = new Link({
      connects: [fail({ code: 'protocol-mismatch', message: 'x' }), ok(NEWER)],
    });
    const launcher = new Launcher();
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(NEWER));
    expect(launcher.calls).toStrictEqual(['install']);
    expect(link.calls).toStrictEqual([['connect'], ['connect']]);
  });

  test('[CONNEC-BUS-U20] without the service the server speaking another protocol stays refused', async () => {
    const refused = fail({ code: 'protocol-mismatch', message: 'x' });
    const link = new Link({ connects: [refused] });
    const launcher = new Launcher({ install: fail({ code: 'unmanaged', message: 'dev' }) });
    expect(await connect(link, launcher).execute()).toStrictEqual(refused);
    expect(link.calls).toStrictEqual([['connect']]);
  });

  test('[CONNEC-BUS-U21] after the restart a server still coming up is waited for', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: true })], 'host:status': [ok({})] },
      drops: [ok(true)],
      status: BACK_NEWER,
    });
    const timer = leaving();
    expect(await connect(link, new Launcher({ build: ok('b2') }), timer).execute()).toStrictEqual(
      ok(NEWER),
    );
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U22] the old server leaving as the interface opens: one restart, the drop, and the connection back with the new build, without connecting again', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: true })], 'host:status': [OFFLINE, ok({})] },
      drops: [ok(true)],
      states: [COMING, BACK_NEWER],
    });
    const launcher = new Launcher({ build: ok('b2') });
    const timer = leaving();
    expect(await connect(link, launcher, timer).execute()).toStrictEqual(ok(NEWER));
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
    ]);
    expect(launcher.calls).toStrictEqual(['build']);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U23] a drop that does not come before the cap moves on to wait for the connection back', async () => {
    // Sem `drops`, a queda nunca vem: só o teto (que aqui acaba na hora) encerra a espera.
    const link = new Link({
      connects: [ok(HERE)],
      replies: { 'host:restart': [ok({ restarting: true })], 'host:status': [ok({})] },
      status: BACK_NEWER,
    });
    const timer = new InstantMock();
    expect(await connect(link, new Launcher({ build: ok('b2') }), timer).execute()).toStrictEqual(
      ok(NEWER),
    );
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U24] a server still coming up as the interface opens: offline, the service installed, and the arrival is ok', async () => {
    const link = new Link({
      replies: { 'host:status': [OFFLINE, ok({})] },
      states: [COMING, BACK_HERE],
    });
    const launcher = new Launcher();
    expect(await connect(link, launcher).execute()).toStrictEqual(ok(HERE));
    expect(launcher.calls).toStrictEqual(['install', 'build']);
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
    ]);
  });

  test('[CONNEC-BUS-U25] an arrival past waitMs with the connection still trying is waited for again, and connects', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: {
        'host:restart': [ok({ restarting: true })],
        'host:status': [OFFLINE, OFFLINE, ok({})],
      },
      drops: [ok(true)],
      states: [COMING, COMING, BACK_NEWER],
    });
    const launcher = new Launcher({ build: ok('b2') });
    const timer = leaving();
    expect(await connect(link, launcher, timer).execute()).toStrictEqual(ok(NEWER));
    expect(launcher.calls).toStrictEqual(['build']);
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U26] past the cap of waits the arrival is server-offline, without installing anything', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: {
        'host:restart': [ok({ restarting: true })],
        'host:status': [OFFLINE, OFFLINE, OFFLINE, ok({})],
      },
      drops: [ok(true)],
      status: COMING,
    });
    const launcher = new Launcher({ build: ok('b2') });
    const timer = leaving();
    expect(await connect(link, launcher, timer).execute()).toStrictEqual(OFFLINE);
    expect(launcher.calls).toStrictEqual(['build']);
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U27] the same build back after the drop gets the service installed once, and the next one connects', async () => {
    const link = new Link({
      connects: [ok(HERE)],
      replies: {
        'host:restart': [ok({ restarting: true })],
        'host:status': [ok({}), OFFLINE, ok({})],
      },
      drops: [ok(true), ok(false)],
      states: [BACK_HERE, COMING, BACK_NEWER],
    });
    const launcher = new Launcher({ build: ok('b2') });
    const timer = leaving();
    expect(await connect(link, launcher, timer).execute()).toStrictEqual(ok(NEWER));
    expect(launcher.calls).toStrictEqual(['build', 'install']);
    expect(link.calls).toStrictEqual([
      ['connect'],
      ['call', 'host:restart', {}],
      ['dropped'],
      ['call', 'host:status', {}],
      ['dropped'],
      ['call', 'host:status', {}],
      ['call', 'host:status', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([LEAVE_CAP, LEAVE_CAP]);
  });

  test('[CONNEC-BUS-U28] an arrival failing for another reason, with the connection still trying, is not waited for again', async () => {
    const refused = fail({ code: 'protocol-mismatch', message: 'x' });
    const link = new Link({ replies: { 'host:status': [refused, ok({})] }, status: COMING });
    const launcher = new Launcher();
    expect(await connect(link, launcher).execute()).toStrictEqual(refused);
    expect(link.calls).toStrictEqual([['connect'], ['call', 'host:status', {}]]);
    expect(launcher.calls).toStrictEqual(['install']);
  });
});
