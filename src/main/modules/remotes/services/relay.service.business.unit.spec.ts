import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { RecordedMock as Ipc } from '../../../shared/providers/ipc/mocks/recorded.mock';
import { InstantMock as Timer } from '../../../shared/providers/timer/mocks/instant.mock';
import { AlignService } from './align.service';
import { RelayService } from './relay.service';
import { SyncService } from './sync.service';

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: null,
  focused: true,
};

const FAR: MachineState = { ...HERE, id: 'forja', name: 'Forja', local: false, focused: false };
const FORJA = { id: 'forja', name: 'Forja', host: 'forja.local', user: null, port: null };

function relay(fleet: Fleet, ipc = new Ipc()): RelayService {
  return new RelayService(fleet, ipc, new SyncService(fleet), new AlignService(fleet, new Timer()));
}

describe('RelayService', () => {
  test('[RELA1-BUS-U01] every event of the machine in focus goes to the windows', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    fleet.focus('forja');
    const ipc = new Ipc();
    const service = relay(fleet, ipc);
    expect(await service.execute('forja', 'chats:changed', { id: 'c1' })).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(await service.execute('forja', 'host:restored', {})).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(ipc.sent).toStrictEqual([
      { channel: 'chats:changed', data: { id: 'c1' } },
      { channel: 'host:restored', data: {} },
    ]);
  });

  test('[RELA1-BUS-U02] the events of a machine out of focus are left aside', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    const ipc = new Ipc();
    expect(await relay(fleet, ipc).execute('forja', 'chats:changed', { id: 'c1' })).toStrictEqual({
      ok: true,
      value: 'dropped',
    });
    expect(await relay(fleet, ipc).execute('forja', 'host:restored', {})).toStrictEqual({
      ok: true,
      value: 'dropped',
    });
    expect(ipc.sent).toStrictEqual([]);
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[RELA1-BUS-U03] from this machine out of focus, transcription and the machines reach the windows, the rest does not', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local remotes:list': [ok({ remotes: [FORJA] })] },
    });
    fleet.focus('forja');
    const ipc = new Ipc();
    const service = relay(fleet, ipc);
    expect(await service.execute('local', 'transcription:changed', {})).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(await service.execute('local', 'remotes:changed', {})).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(await service.execute('local', 'chats:changed', { id: 'c1' })).toStrictEqual({
      ok: true,
      value: 'dropped',
    });
    expect(ipc.sent).toStrictEqual([
      { channel: 'transcription:changed', data: {} },
      { channel: 'remotes:changed', data: {} },
    ]);
  });

  test('[RELA1-BUS-U04] when the list of machines changes on this machine, the fleet is reconciled', async () => {
    const fleet = new Fleet({ replies: { 'local remotes:list': [ok({ remotes: [FORJA] })] } });
    const ipc = new Ipc();
    expect(await relay(fleet, ipc).execute('local', 'remotes:changed', {})).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'remotes:list', {}],
      ['sync', [FORJA]],
    ]);
    expect(ipc.sent).toStrictEqual([{ channel: 'remotes:changed', data: {} }]);
  });

  test('[RELA1-BUS-U05] when the local connection comes in, the fleet is reconciled and the windows hear it, even with a remote in focus', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local remotes:list': [ok({ remotes: [] })] },
    });
    fleet.focus('forja');
    const ipc = new Ipc();
    expect(await relay(fleet, ipc).execute('local', 'host:restored', {})).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(fleet.calls).toStrictEqual([
      ['focus', 'forja'],
      ['call', 'local', 'remotes:list', {}],
      ['sync', []],
    ]);
    expect(ipc.sent).toStrictEqual([{ channel: 'host:restored', data: {} }]);
  });

  test('[RELA1-BUS-U09] a remote, even in focus, never speaks on the channels of this machine or of the app itself', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    fleet.focus('forja');
    const ipc = new Ipc();
    const service = relay(fleet, ipc);
    const forged = await Promise.all(
      [
        'transcription:changed',
        'remotes:changed',
        'updates:changed',
        'browser:changed',
        'browser:command',
      ].map((channel) => service.execute('forja', channel, {})),
    );
    expect(forged).toStrictEqual(Array.from({ length: 5 }, () => ({ ok: true, value: 'dropped' })));
    expect(await service.execute('forja', 'chats:changed', { id: 'c1' })).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(ipc.sent).toStrictEqual([{ channel: 'chats:changed', data: { id: 'c1' } }]);
    expect(fleet.calls).toStrictEqual([['focus', 'forja']]);
  });

  test('[RELA1-BUS-U10] this machine in focus speaks on every channel, the ones of the app included', async () => {
    const fleet = new Fleet({ replies: { 'local remotes:list': [ok({ remotes: [] })] } });
    const ipc = new Ipc();
    const service = relay(fleet, ipc);
    await service.execute('local', 'browser:command', { pilot: 'ui-1' });
    await service.execute('local', 'transcription:changed', {});
    await service.execute('local', 'remotes:changed', {});
    expect(ipc.sent).toStrictEqual([
      { channel: 'browser:command', data: { pilot: 'ui-1' } },
      { channel: 'transcription:changed', data: {} },
      { channel: 'remotes:changed', data: {} },
    ]);
  });

  test('[RELA1-BUS-U06] the same events from another machine reconcile nothing', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    fleet.focus('forja');
    const service = relay(fleet);
    await service.execute('forja', 'remotes:changed', {});
    await service.execute('forja', 'host:restored', {});
    expect(fleet.calls).toStrictEqual([['focus', 'forja']]);
  });

  test('[RELA1-BUS-U07] a list that cannot be read does not hold the event', async () => {
    const fleet = new Fleet();
    const ipc = new Ipc();
    expect(await relay(fleet, ipc).execute('local', 'host:restored', {})).toStrictEqual({
      ok: true,
      value: 'forwarded',
    });
    expect(ipc.sent).toStrictEqual([{ channel: 'host:restored', data: {} }]);
  });

  test('[RELA1-BUS-U08] a fleet without a focus, or windows that fail, come back as the failure', async () => {
    const lost = new Fleet({ focused: fail({ code: 'boom', message: 'b' }) });
    expect(await relay(lost).execute('local', 'chats:changed', {})).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
    const closed = new Ipc({ code: 'no-window', message: 'sem janela' });
    expect(await relay(new Fleet(), closed).execute('local', 'chats:changed', {})).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'sem janela' },
    });
  });

  test('[RELA1-BUS-U11] a remote that comes in on another version is asked for the version of the interface, and each step of its sync is marked', async () => {
    const older = { ...FAR, server: { id: 'srv', name: 'forja', version: '0.9.0', build: 'b0' } };
    const downloading = {
      version: '1.0.0',
      phase: 'downloading',
      received: 10,
      total: 100,
      error: null,
    };
    const fleet = new Fleet({
      states: ok([HERE, older]),
      replies: { 'forja host:upgrade': [ok(downloading)] },
    });
    const service = relay(fleet);
    await service.execute('forja', 'host:restored', {});
    expect(fleet.calls).toStrictEqual([['call', 'forja', 'host:upgrade', { version: '1.0.0' }]]);
    await service.execute('forja', 'host:upgrading', { ...downloading, phase: 'installing' });
    const step = { version: '1.0.0', received: 10, total: 100, reason: null };
    expect(fleet.marks).toStrictEqual([
      ['forja', { ...step, state: 'downloading' }],
      ['forja', { ...step, state: 'syncing' }],
    ]);
  });

  test('[RELA1-BUS-U12] the comeback of this machine aligns nothing', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    await relay(fleet).execute('local', 'host:restored', {});
    expect(fleet.marks).toStrictEqual([]);
    expect(fleet.calls).toStrictEqual([['call', 'local', 'remotes:list', {}]]);
  });
});
