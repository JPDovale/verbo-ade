import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { AlignService } from './align.service';

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
  focused: true,
};

/** A remota conectada, com o servidor de lá na versão dada. */
function forja(version: string): MachineState {
  return {
    id: 'forja',
    name: 'Forja',
    local: false,
    address: 'forja',
    state: 'connected',
    error: null,
    server: { id: 'srv-forja', name: 'forja', version, build: 'b' },
    focused: false,
  };
}

/** Como a sincronização está no servidor de lá (a do app, 1.0.0). */
function upgrade(phase: string, more: object = {}) {
  return { version: '1.0.0', phase, received: null, total: null, error: null, ...more };
}

/** Como a remota aparece na lista de máquinas. */
function sync(state: string, more: object = {}) {
  return { state, version: '1.0.0', received: null, total: null, reason: null, ...more };
}

/** Deixa rodar o que já está na fila das promessas (o pedido de reinício, em segundo plano). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

const RESTORED = { machine: 'forja', cause: 'restored' } as const;
const ASKED = { machine: 'forja', cause: 'asked' } as const;
const UPGRADE = ['call', 'forja', 'host:upgrade', { version: '1.0.0' }];
const RESTART = ['call', 'forja', 'host:restart', {}];

describe('AlignService', () => {
  test('[ALIG0-BUS-U01] a remote on the version of the interface is up to date, with nothing asked; this machine and an unknown one are refused', async () => {
    const fleet = new Fleet({ states: ok([HERE, forja('1.0.0')]) });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('current')));
    expect([fleet.calls, fleet.marks]).toStrictEqual([[], [['forja', sync('current')]]]);
    expect(await align.execute({ machine: 'local', cause: 'asked' })).toStrictEqual(
      fail({ code: 'unavailable', message: 'O servidor desta máquina segue o app dela.' }),
    );
    expect(await align.execute({ machine: 'sumida', cause: 'asked' })).toStrictEqual(
      fail({ code: 'not-found', message: 'A máquina sumida não está nesta interface.' }),
    );
  });

  test('[ALIG0-BUS-U02] a development interface asks nothing: the remote is unavailable, with the reason', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      release: ok({ version: '1.0.0', development: true }),
    });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('unavailable', { reason: 'development' })),
    );
    expect(await align.execute(ASKED)).toStrictEqual(
      ok(sync('unavailable', { reason: 'development' })),
    );
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[ALIG0-BUS-U03] on another version, the server there is asked for the version of the interface, and each step shows: downloading with the bytes, verifying and installing as syncing', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('downloading', { received: 0, total: 900 }))] },
    });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('downloading', { received: 0, total: 900 })),
    );
    const progress = upgrade('downloading', { received: 450, total: 900 });
    await align.execute({ machine: 'forja', cause: 'upgrading', data: progress });
    await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('verifying') });
    await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('installing') });
    expect(fleet.calls).toStrictEqual([UPGRADE]);
    expect(fleet.marks).toStrictEqual([
      ['forja', sync('downloading', { received: 0, total: 900 })],
      ['forja', sync('downloading', { received: 450, total: 900 })],
      ['forja', sync('syncing')],
      ['forja', sync('syncing')],
    ]);
  });

  test('[ALIG0-BUS-U04] the news of a sync to another version, or that cannot be read, change nothing', async () => {
    const fleet = new Fleet({ states: ok([HERE, forja('0.9.0')]) });
    const align = new AlignService(fleet, new InstantMock());
    const other = { ...upgrade('installing'), version: '1.1.0' };
    expect(
      await align.execute({ machine: 'forja', cause: 'upgrading', data: other }),
    ).toStrictEqual(ok(null));
    expect(
      await align.execute({ machine: 'forja', cause: 'upgrading', data: { phase: 'ready' } }),
    ).toStrictEqual(ok(null));
    expect([fleet.calls, fleet.marks]).toStrictEqual([[], []]);
  });

  test('[ALIG0-BUS-U05] a server that does not know the operation is manual, the server of an app is unavailable, and one already there is up to date', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [
          fail({ code: 'unknown-channel', message: 'O servidor não atende host:upgrade.' }),
          fail({ code: 'not-headless', message: 'É o do app.' }),
          fail({ code: 'already-current', message: 'Já está.' }),
        ],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('manual')));
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('unavailable', { reason: 'app' })));
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('current')));
    expect(fleet.calls).toStrictEqual([UPGRADE, UPGRADE, UPGRADE]);
  });

  test('[ALIG0-BUS-U06] a request that does not go through is failed with the code, and the next comeback asks again', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [
          fail({ code: 'server-offline', message: 'A máquina Forja está fora do ar.' }),
          ok(upgrade('downloading')),
        ],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'server-offline' })),
    );
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('downloading')));
    expect(fleet.calls).toStrictEqual([UPGRADE, UPGRADE]);
  });

  test('[ALIG0-BUS-U07] installed, the remote waits for the turns there: the restart is asked again every minute until the server takes it', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [ok(upgrade('installing'))],
        'forja host:restart': [ok({ restarting: false }), ok({ restarting: true })],
      },
    });
    const timer = new InstantMock();
    const align = new AlignService(fleet, timer);
    await align.execute(RESTORED);
    expect(
      await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('ready') }),
    ).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART, RESTART]);
    expect(timer.sleeps).toStrictEqual([60_000]);
    await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('ready') });
    await settle();
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART, RESTART]);
  });

  test('[ALIG0-BUS-U08] back from the restart it took, still on the old version, the sync failed', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [ok(upgrade('ready'))],
        'forja host:restart': [ok({ restarting: true })],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'install-failed' })),
    );
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'install-failed' })),
    );
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART]);
  });

  test('[ALIG0-BUS-U09] a sync that fails there is failed with its reason, which stays across comebacks without asking again', async () => {
    const mismatch = { code: 'checksum-mismatch', message: 'não confere' };
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('downloading'))] },
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    expect(
      await align.execute({
        machine: 'forja',
        cause: 'upgrading',
        data: upgrade('failed', { error: mismatch }),
      }),
    ).toStrictEqual(ok(sync('failed', { reason: 'checksum-mismatch' })));
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'checksum-mismatch' })),
    );
    expect(fleet.calls).toStrictEqual([UPGRADE]);
  });

  test('[ALIG0-BUS-U10] one sync per remote in a session: once it got there, a version that changes again is contested, and asking by hand syncs again', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [ok(upgrade('ready')), ok(upgrade('downloading'))],
        'forja host:restart': [ok({ restarting: true })],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    await settle();
    fleet.place([HERE, forja('1.0.0')]);
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('current')));
    fleet.place([HERE, forja('1.1.0')]);
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'contested' })),
    );
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART]);
    expect(await align.execute(ASKED)).toStrictEqual(ok(sync('downloading')));
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART, UPGRADE]);
  });

  test('[ALIG0-BUS-U11] back already on the version without having waited for the restart (the server fell after installing): up to date, with no restart, no failure and no second request', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('installing'))] },
    });
    const align = new AlignService(fleet, new EndlessMock([60_000]));
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('syncing')));
    fleet.place([HERE, forja('1.0.0')]);
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('current')));
    await settle();
    expect(fleet.calls).toStrictEqual([UPGRADE]);
    expect(fleet.marks).toStrictEqual([
      ['forja', sync('syncing')],
      ['forja', sync('current')],
    ]);
  });

  test('[ALIG0-BUS-U12] back still on the old version while the sync was on its way (no restart taken), the server is asked again: it joins the same sync, and the restart is asked again', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [
          ok(upgrade('downloading')),
          ok(upgrade('ready')),
          ok(upgrade('ready')),
        ],
        'forja host:restart': [fail({ code: 'server-offline', message: 'caiu' })],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('waiting')));
    expect(fleet.calls).toStrictEqual([UPGRADE, UPGRADE, RESTART, UPGRADE, RESTART]);
  });

  test('[ALIG0-BUS-U13] asked by hand while waiting for the restart, the server is asked again, but the restart is not asked twice', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('ready')), ok(upgrade('ready'))] },
      silent: ['forja host:restart'],
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    expect(await align.execute(ASKED)).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART, UPGRADE]);
  });

  test('[ALIG0-BUS-U14] the server answers the ready sync of another version (left by another interface): the remote shows waiting, and the restart is asked every minute until the server takes it', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [ok({ ...upgrade('ready'), version: '0.9.5' })],
        'forja host:restart': [ok({ restarting: false }), ok({ restarting: true })],
      },
    });
    const timer = new InstantMock();
    const align = new AlignService(fleet, timer);
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART, RESTART]);
    expect(timer.sleeps).toStrictEqual([60_000]);
    expect(fleet.marks).toStrictEqual([['forja', sync('waiting')]]);
  });

  test('[ALIG0-BUS-U15] back from the restart taken for the ready version of another interface, on that version, the sync is not failed: the version of the interface is asked again from scratch', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [
          ok({ ...upgrade('ready'), version: '0.9.5' }),
          ok(upgrade('downloading')),
        ],
        'forja host:restart': [ok({ restarting: true }), ok({ restarting: true })],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    await settle();
    fleet.place([HERE, forja('0.9.5')]);
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('downloading')));
    expect(
      await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('ready') }),
    ).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART, UPGRADE, RESTART]);
    fleet.place([HERE, forja('0.9.5')]);
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'install-failed' })),
    );
  });

  test('[ALIG0-BUS-U16] the server answers a sync of another version still on its way: upgrade-busy, with no restart, and the next comeback asks again', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [
          ok({ ...upgrade('installing'), version: '0.9.5' }),
          ok(upgrade('downloading')),
        ],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    expect(await align.execute(RESTORED)).toStrictEqual(
      ok(sync('failed', { reason: 'upgrade-busy' })),
    );
    await settle();
    expect(await align.execute(RESTORED)).toStrictEqual(ok(sync('downloading')));
    expect(fleet.calls).toStrictEqual([UPGRADE, UPGRADE]);
  });

  test('[ALIG0-BUS-U17] the reply of the request that arrives after a newer phase (downloading after ready) marks nothing and does not ask for the restart again: it answers how the remote shows', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('downloading'))] },
      held: ['forja host:upgrade'],
      silent: ['forja host:restart'],
    });
    const align = new AlignService(fleet, new InstantMock());
    const asked = align.execute(RESTORED);
    const ready = await align.execute({
      machine: 'forja',
      cause: 'upgrading',
      data: upgrade('ready'),
    });
    fleet.free('forja host:upgrade');
    expect(await asked).toStrictEqual(ok(sync('waiting')));
    await settle();
    expect(ready).toStrictEqual(ok(sync('waiting')));
    expect(fleet.calls).toStrictEqual([UPGRADE, RESTART]);
    expect(fleet.marks).toStrictEqual([['forja', sync('waiting')]]);
  });

  test('[ALIG0-BUS-U18] the reply of the request that arrives after the sync failed there marks nothing', async () => {
    const mismatch = { code: 'checksum-mismatch', message: 'não confere' };
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('installing'))] },
      held: ['forja host:upgrade'],
    });
    const align = new AlignService(fleet, new InstantMock());
    const asked = align.execute(RESTORED);
    await align.execute({
      machine: 'forja',
      cause: 'upgrading',
      data: upgrade('failed', { error: mismatch }),
    });
    fleet.free('forja host:upgrade');
    expect(await asked).toStrictEqual(ok(sync('failed', { reason: 'checksum-mismatch' })));
    expect(fleet.marks).toStrictEqual([['forja', sync('failed', { reason: 'checksum-mismatch' })]]);
  });

  test('[ALIG0-BUS-U19] the reply of the request with fewer bytes than the download already shown marks nothing', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [ok(upgrade('downloading', { received: 100, total: 900 }))],
      },
      held: ['forja host:upgrade'],
    });
    const align = new AlignService(fleet, new InstantMock());
    const asked = align.execute(RESTORED);
    const progress = upgrade('downloading', { received: 450, total: 900 });
    await align.execute({ machine: 'forja', cause: 'upgrading', data: progress });
    fleet.free('forja host:upgrade');
    expect(await asked).toStrictEqual(ok(sync('downloading', { received: 450, total: 900 })));
    expect(fleet.marks).toStrictEqual([
      ['forja', sync('downloading', { received: 450, total: 900 })],
    ]);
  });

  test('[ALIG0-BUS-U20] news of a phase behind the one shown is ignored, and one ahead of it shows', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: { 'forja host:upgrade': [ok(upgrade('verifying'))] },
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    const back = upgrade('downloading', { received: 800, total: 900 });
    expect(await align.execute({ machine: 'forja', cause: 'upgrading', data: back })).toStrictEqual(
      ok(null),
    );
    expect(
      await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('installing') }),
    ).toStrictEqual(ok(sync('syncing')));
    expect(fleet.marks).toStrictEqual([
      ['forja', sync('syncing')],
      ['forja', sync('syncing')],
    ]);
  });

  test('[ALIG0-BUS-U21] a new request after the sync failed starts again: downloading shows', async () => {
    const fleet = new Fleet({
      states: ok([HERE, forja('0.9.0')]),
      replies: {
        'forja host:upgrade': [ok(upgrade('installing')), ok(upgrade('downloading'))],
      },
    });
    const align = new AlignService(fleet, new InstantMock());
    await align.execute(RESTORED);
    await align.execute({ machine: 'forja', cause: 'upgrading', data: upgrade('failed') });
    expect(await align.execute(ASKED)).toStrictEqual(ok(sync('downloading')));
    expect(fleet.calls).toStrictEqual([UPGRADE, UPGRADE]);
    expect(fleet.marks).toStrictEqual([
      ['forja', sync('syncing')],
      ['forja', sync('failed', { reason: 'install-failed' })],
      ['forja', sync('downloading')],
    ]);
  });
});
