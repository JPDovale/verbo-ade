import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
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
});
