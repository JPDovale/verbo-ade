import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { OverviewService } from './overview.service';
import { DetailsService } from './details.service';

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
const DISK = [{ kind: 'private', used: 30, free: 70, total: 100 }] as const;
const BUSY = { cpu: 97, cores: 64, memory: { used: 90_000, total: 128_000 } };

/** A GPU que cada servidor lê na própria máquina: a daqui e a da forja. */
const HERE_GPU = [{ name: 'GeForce RTX 3060', used: 12, memory: { used: 1_000, total: 12_000 } }];
const FAR_GPU = [
  { name: 'A100', used: 88, memory: { used: 70_000, total: 80_000 } },
  { name: 'A100', used: 40, memory: { used: 20_000, total: 80_000 } },
];

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

/** O que a forja diz dos limites, da ocupação e das contas dela. */
const FORJA_DETAILS = {
  'forja machine:limits': [ok({ tests: 2, sandboxes: null, commands: 4 })],
  'forja tests:occupancy': [ok({ running: 1, queued: 3 })],
  'forja sandboxes:occupancy': [ok({ running: 2, queued: 0 })],
  'forja connections:list': [
    ok({
      connections: [{ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' }],
    }),
  ],
  'forja connections:status': [ok({ id: 'codex-casa', signedIn: true, detail: 'Conectada.' })],
  'forja code-host:describe': [ok({ id: 'github', label: 'GitHub', mcp: null })],
  'forja code-host:list': [ok({ accounts: [{ id: 'github-t1', login: 'ana' }] })],
};

describe('OverviewService', () => {
  test('[OVER0-BUS-U01] each connected machine says its usage, the local first', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local machine:usage': [ok(USAGE)], 'forja machine:usage': [ok(BUSY)] },
    });
    const timer = new InstantMock();
    expect(
      await new OverviewService(fleet, timer, new DetailsService(new Fleet())).execute(),
    ).toStrictEqual({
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
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual({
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
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual({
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
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual({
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
    const overview = new OverviewService(fleet, new InstantMock(), new DetailsService(new Fleet()));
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
    const overview = new OverviewService(fleet, new InstantMock(), new DetailsService(new Fleet()));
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
        'forja machine:usage': [ok({ ...BUSY, npu: 3 })],
      },
    });
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual({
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
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[OVER0-BUS-U09] a connected machine comes with its limits and accounts once read; one out of the air comes without them', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR, DOWN]),
      replies: {
        'local machine:usage': [ok(USAGE), ok(USAGE)],
        'forja machine:usage': [ok(BUSY), ok(BUSY)],
        ...FORJA_DETAILS,
      },
    });
    const overview = new OverviewService(fleet, new InstantMock(), new DetailsService(fleet));
    await overview.execute();
    await settle();
    expect(await overview.execute()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          {
            ...FAR,
            usage: BUSY,
            jobs: {
              tests: { limit: 2, occupancy: { running: 1, queued: 3 } },
              sandboxes: { limit: null, occupancy: { running: 2, queued: 0 } },
            },
            accounts: [
              {
                kind: 'provider',
                id: 'codex-casa',
                provider: 'codex',
                label: 'Casa',
                status: { signedIn: true, detail: 'Conectada.' },
              },
              { kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' },
            ],
          },
          { ...DOWN, usage: null },
        ],
      },
    });
  });

  test('[OVER0-BUS-U10] the usage of an older server, without the disks, comes without them; a newer one brings them', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: {
        'local machine:usage': [ok({ ...USAGE, disk: DISK })],
        'forja machine:usage': [ok(BUSY)],
      },
    });
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: { ...USAGE, disk: [...DISK] } },
          { ...FAR, usage: BUSY },
        ],
      },
    });
  });

  test('[OVER0-BUS-U11] each machine comes with how its server is with the version of the interface', async () => {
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
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual(
      ok({
        machines: [
          { ...HERE, sync: current, usage: USAGE },
          { ...FAR, sync: waiting, usage: BUSY },
        ],
      }),
    );
  });

  test('[OVER0-BUS-U12] each machine shows the GPU its own server read, as it came: the remote one is not the local one', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: {
        'local machine:usage': [ok({ ...USAGE, gpu: HERE_GPU })],
        'forja machine:usage': [ok({ ...BUSY, gpu: FAR_GPU })],
      },
    });
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual(
      ok({
        machines: [
          { ...HERE, usage: { ...USAGE, gpu: HERE_GPU } },
          { ...FAR, usage: { ...BUSY, gpu: FAR_GPU } },
        ],
      }),
    );
  });

  test('[OVER0-BUS-U13] an older server answers without the GPU, and its usage comes without it, next to a machine that has one', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: {
        'local machine:usage': [ok({ ...USAGE, gpu: HERE_GPU })],
        'forja machine:usage': [ok(BUSY)],
      },
    });
    expect(
      await new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet()),
      ).execute(),
    ).toStrictEqual(
      ok({
        machines: [
          { ...HERE, usage: { ...USAGE, gpu: HERE_GPU } },
          { ...FAR, usage: BUSY },
        ],
      }),
    );
  });
});
