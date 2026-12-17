import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { OverviewService } from './overview.service';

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

const FAR: MachineState = {
  id: 'forja',
  name: 'Forja',
  local: false,
  address: 'ana@forja.local:2222',
  state: 'connected',
  error: null,
  server: { id: 'srv-far', name: 'forja', version: '1.0.0', build: 'b1' },
  focused: false,
};

const DOWN: MachineState = {
  ...FAR,
  id: 'porao',
  name: 'Porão',
  state: 'offline',
  error: 'ssh: connect to host porao port 22: Connection refused',
  server: null,
};

const USAGE = { cpu: 12.5, cores: 8, memory: { used: 4_000, total: 16_000 } };
const BUSY = { cpu: 97, cores: 64, memory: { used: 90_000, total: 128_000 } };

describe('OverviewService', () => {
  test('[OVER0-BUS-U01] each connected machine says its usage, the local first', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local machine:usage': [ok(USAGE)], 'forja machine:usage': [ok(BUSY)] },
    });
    const timer = new InstantMock();
    expect(await new OverviewService(fleet, timer).execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...FAR, usage: BUSY },
        ],
      },
    });
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'machine:usage', {}],
      ['call', 'forja', 'machine:usage', {}],
    ]);
    expect(timer.sleeps).toStrictEqual([2_000, 2_000]);
  });

  test('[OVER0-BUS-U02] a machine out of the air is not asked, and has no usage', async () => {
    const fleet = new Fleet({
      states: ok([HERE, DOWN]),
      replies: { 'local machine:usage': [ok(USAGE)] },
    });
    expect(await new OverviewService(fleet, new InstantMock()).execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...DOWN, usage: null },
        ],
      },
    });
    expect(fleet.calls).toStrictEqual([['call', 'local', 'machine:usage', {}]]);
  });

  test('[OVER0-BUS-U03] a machine whose call fails has no usage, and the others keep theirs', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: {
        'local machine:usage': [ok(USAGE)],
        'forja machine:usage': [fail({ code: 'server-offline', message: 'caiu' })],
      },
    });
    expect(await new OverviewService(fleet, new InstantMock()).execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...FAR, usage: null },
        ],
      },
    });
  });

  test('[OVER0-BUS-U04] a machine that takes longer than the deadline has no usage', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local machine:usage': [ok(USAGE)] },
      silent: ['forja machine:usage'],
    });
    expect(await new OverviewService(fleet, new InstantMock()).execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...FAR, usage: null },
        ],
      },
    });
  });

  test('[OVER0-BUS-U07] a machine that did not answer the last question is not asked again: the questions do not pile up', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local machine:usage': [ok(USAGE), ok(BUSY), ok(USAGE)] },
      silent: ['forja machine:usage'],
    });
    const overview = new OverviewService(fleet, new InstantMock());
    await overview.execute();
    await overview.execute();
    expect(await overview.execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...FAR, usage: null },
        ],
      },
    });
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'machine:usage', {}],
      ['call', 'forja', 'machine:usage', {}],
      ['call', 'local', 'machine:usage', {}],
      ['call', 'local', 'machine:usage', {}],
    ]);
  });

  test('[OVER0-BUS-U08] a machine whose call failed is asked again the next time', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: {
        'local machine:usage': [ok(USAGE), ok(USAGE)],
        'forja machine:usage': [fail({ code: 'server-offline', message: 'caiu' }), ok(BUSY)],
      },
    });
    const overview = new OverviewService(fleet, new InstantMock());
    await overview.execute();
    expect(await overview.execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...FAR, usage: BUSY },
        ],
      },
    });
  });

  test('[OVER0-BUS-U05] an answer that is not a usage is left out, and one from a newer server is read', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: {
        'local machine:usage': [ok({ cpu: 'muito' })],
        'forja machine:usage': [ok({ ...BUSY, gpu: 3 })],
      },
    });
    expect(await new OverviewService(fleet, new InstantMock()).execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: null },
          { ...FAR, usage: BUSY },
        ],
      },
    });
  });

  test('[OVER0-BUS-U06] a fleet that cannot say its machines fails the overview', async () => {
    const fleet = new Fleet({ states: fail({ code: 'boom', message: 'b' }) });
    expect(await new OverviewService(fleet, new InstantMock()).execute()).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[OVER0-BUS-U09] each machine comes with how its server is with the version of the interface', async () => {
    const waiting = {
      state: 'waiting',
      version: '1.1.0',
      received: null,
      total: null,
      reason: null,
    } as const;
    const current = { ...waiting, state: 'current' } as const;
    const fleet = new Fleet({
      states: ok([
        { ...HERE, sync: current },
        { ...FAR, sync: waiting },
      ]),
      replies: { 'local machine:usage': [ok(USAGE)], 'forja machine:usage': [ok(BUSY)] },
    });
    expect(await new OverviewService(fleet, new InstantMock()).execute()).toStrictEqual(
      ok({
        machines: [
          { ...HERE, sync: current, usage: USAGE },
          { ...FAR, sync: waiting, usage: BUSY },
        ],
      }),
    );
  });
});
