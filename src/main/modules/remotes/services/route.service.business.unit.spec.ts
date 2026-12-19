import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { RouteService } from './route.service';

/** As operações que vão sempre ao servidor desta máquina. */
const LOCAL = [
  'transcription:model',
  'transcription:download',
  'transcription:start',
  'transcription:append',
  'transcription:transcribe',
  'transcription:list',
  'transcription:audio',
  'transcription:remove',
  'transcription:cancel',
  'transcription:tuning',
  'transcription:tune',
  'settings:appearance',
  'settings:theme',
  'settings:font',
  'settings:language',
  'settings:glass',
  'settings:backdrop',
  'settings:wallpaper',
  'settings:pickWallpaper',
  'settings:composer',
  'settings:remember',
  'remotes:list',
  'remotes:add',
  'remotes:remove',
];

/** Um exemplo de cada módulo do que vai à máquina em foco. */
const FOCUSED = [
  'chats:list',
  'projects:list',
  'projects:browse',
  'agents:list',
  'settings:validate',
  'machine:usage',
  'machine:limits',
  'host:status',
  'terminals:open',
];

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: null,
  focused: false,
};

const FORJA: MachineState = { ...HERE, id: 'forja', name: 'Forja', local: false, focused: true };

/** A sincronização da remota no estado dado. */
function syncOf(
  state: 'current' | 'syncing' | 'downloading' | 'waiting' | 'failed' | 'manual' | 'unavailable',
) {
  return { state, version: '1.0.0', received: null, total: null, reason: null };
}

describe('RouteService', () => {
  test('[ROUTE-BUS-U01] transcription, appearance and the list of machines always go to this machine', async () => {
    const fleet = new Fleet();
    const route = new RouteService(fleet);
    await Promise.all(LOCAL.map((channel) => route.execute(channel, { a: 1 })));
    expect(fleet.calls).toStrictEqual(LOCAL.map((channel) => ['call', 'local', channel, { a: 1 }]));
  });

  test('[ROUTE-BUS-U02] everything else goes to the machine in focus', async () => {
    const fleet = new Fleet();
    const route = new RouteService(fleet);
    await Promise.all(FOCUSED.map((channel) => route.execute(channel, {})));
    expect(fleet.calls).toStrictEqual(FOCUSED.map((channel) => ['call', null, channel, {}]));
  });

  test('[ROUTE-BUS-U03] answers what the server of the machine answered, value or failure', async () => {
    const fleet = new Fleet({
      replies: {
        'local chats:list': [ok({ chats: [] }), fail({ code: 'server-offline', message: 'caiu' })],
      },
    });
    const route = new RouteService(fleet);
    expect(await route.execute('chats:list', {})).toStrictEqual({ ok: true, value: { chats: [] } });
    expect(await route.execute('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'caiu' },
    });
  });

  test('[ROUTE-BUS-U04] a remote in focus whose version is changing, or did not become the one of the interface, gets no work: out-of-sync', async () => {
    const fleet = new Fleet({ states: ok([HERE, FORJA]), focused: ok('forja') });
    const route = new RouteService(fleet);
    const refused = fail({
      code: 'out-of-sync',
      message: 'O servidor da máquina Forja não está na versão desta interface.',
    });
    fleet.mark('forja', syncOf('syncing'));
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    fleet.mark('forja', syncOf('downloading'));
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    fleet.mark('forja', { ...syncOf('downloading'), received: 450, total: 900 });
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    fleet.mark('forja', syncOf('failed'));
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[ROUTE-BUS-U05] a remote that only warns (manual, unavailable) or is up to date gets the work', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FORJA]),
      replies: { 'forja chats:list': [ok(1), ok(2), ok(3)] },
    });
    fleet.focus('forja');
    const route = new RouteService(fleet);
    fleet.mark('forja', syncOf('manual'));
    expect(await route.execute('chats:list', {})).toStrictEqual(ok(1));
    fleet.mark('forja', syncOf('unavailable'));
    expect(await route.execute('chats:list', {})).toStrictEqual(ok(2));
    fleet.mark('forja', syncOf('current'));
    expect(await route.execute('chats:list', {})).toStrictEqual(ok(3));
  });

  test('[ROUTE-BUS-U07] a remote waiting for the restart (installed, the turns there still going) gets the work: a turn waiting for the person can be answered', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FORJA]),
      replies: { 'forja chats:list': [ok(1)], 'forja connections:login': [ok(2)] },
    });
    fleet.focus('forja');
    fleet.mark('forja', syncOf('waiting'));
    const route = new RouteService(fleet);
    expect(await route.execute('chats:list', {})).toStrictEqual(ok(1));
    expect(await route.execute('connections:login', { id: 'codex-pessoal' })).toStrictEqual(ok(2));
    expect(fleet.calls).toStrictEqual([
      ['focus', 'forja'],
      ['call', null, 'chats:list', {}],
      ['call', null, 'connections:login', { id: 'codex-pessoal', remote: true }],
    ]);
  });

  test('[ROUTE-BUS-U08] the login of an account asked of a remote in focus says remote (by device); with this machine in focus, or on another channel, the input goes intact', async () => {
    const fleet = new Fleet({ states: ok([HERE, FORJA]) });
    const route = new RouteService(fleet);
    await route.execute('connections:login', { id: 'codex-pessoal' });
    fleet.focus('forja');
    await route.execute('connections:login', { id: 'codex-pessoal' });
    await route.execute('connections:status', { id: 'codex-pessoal' });
    expect(fleet.calls).toStrictEqual([
      ['call', null, 'connections:login', { id: 'codex-pessoal' }],
      ['focus', 'forja'],
      ['call', null, 'connections:login', { id: 'codex-pessoal', remote: true }],
      ['call', null, 'connections:status', { id: 'codex-pessoal' }],
    ]);
  });

  test('[ROUTE-BUS-U09] the login of an account on a remote in focus held by its sync is out-of-sync too', async () => {
    const fleet = new Fleet({ states: ok([HERE, FORJA]), focused: ok('forja') });
    fleet.mark('forja', syncOf('failed'));
    const login = new RouteService(fleet).execute('connections:login', { id: 'codex-pessoal' });
    expect(await login).toStrictEqual(
      fail({
        code: 'out-of-sync',
        message: 'O servidor da máquina Forja não está na versão desta interface.',
      }),
    );
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[ROUTE-BUS-U10] a remote whose sync failed while downloading the package gets the work; one whose install failed, or was busy or contested, or failed for an unknown reason, does not', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FORJA]),
      replies: { 'forja chats:list': [ok('download'), ok('not-found'), ok('checksum')] },
    });
    fleet.focus('forja');
    const route = new RouteService(fleet);
    const refused = fail({
      code: 'out-of-sync',
      message: 'O servidor da máquina Forja não está na versão desta interface.',
    });
    fleet.mark('forja', { ...syncOf('failed'), reason: 'download-failed' });
    expect(await route.execute('chats:list', {})).toStrictEqual(ok('download'));
    fleet.mark('forja', { ...syncOf('failed'), reason: 'not-found' });
    expect(await route.execute('chats:list', {})).toStrictEqual(ok('not-found'));
    fleet.mark('forja', { ...syncOf('failed'), reason: 'checksum-mismatch' });
    expect(await route.execute('chats:list', {})).toStrictEqual(ok('checksum'));
    fleet.mark('forja', { ...syncOf('failed'), reason: 'install-failed' });
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    fleet.mark('forja', { ...syncOf('failed'), reason: 'upgrade-busy' });
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    fleet.mark('forja', { ...syncOf('failed'), reason: 'contested' });
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    fleet.mark('forja', { ...syncOf('failed'), reason: 'outro' });
    expect(await route.execute('chats:list', {})).toStrictEqual(refused);
    expect(fleet.calls).toStrictEqual([
      ['focus', 'forja'],
      ['call', null, 'chats:list', {}],
      ['call', null, 'chats:list', {}],
      ['call', null, 'chats:list', {}],
    ]);
  });

  test('[ROUTE-BUS-U06] what always goes to this machine still does, with a remote in focus held by its sync', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FORJA]),
      focused: ok('forja'),
      replies: { 'local remotes:list': [ok({ remotes: [] })] },
    });
    fleet.mark('forja', syncOf('failed'));
    expect(await new RouteService(fleet).execute('remotes:list', {})).toStrictEqual(
      ok({ remotes: [] }),
    );
    expect(fleet.calls).toStrictEqual([['call', 'local', 'remotes:list', {}]]);
  });
});
