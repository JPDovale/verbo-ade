import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import {
  ScriptedMock as Fleet,
  type FleetScript,
} from '../../../shared/providers/fleet/mocks/scripted.mock';
import { DetailsService } from './details.service';

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

const LIMITS = ok({ tests: 2, sandboxes: 3, commands: 4 });
const TESTS = ok({ running: 1, queued: 0 });
const SANDBOXES = ok({ running: 0, queued: 2 });
const COMMANDS = ok({ running: 1, queued: 3 });
const CASA = { id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' };
const LISTED = ok({ connections: [CASA] });
const SIGNED = ok({ id: 'codex-casa', signedIn: true, detail: 'Conectada.' });
const EXPIRED = ok({ id: 'codex-casa', signedIn: false, detail: 'O login expirou.' });
const HOST = ok({ id: 'github', label: 'GitHub', mcp: null });
const HOSTED = ok({ accounts: [{ id: 'github-t1', login: 'ana' }] });

/** Uma pergunta que falhou: a máquina caiu. */
const OFFLINE = fail({ code: 'server-offline', message: 'A forja caiu.' });

/** Só os limites lidos, sem a ocupação. */
const LIMITED = {
  tests: { limit: 2, occupancy: null },
  sandboxes: { limit: 3, occupancy: null },
};

/** Os limites lidos, com a ocupação de cada um. */
const JOBS = {
  tests: { limit: 2, occupancy: { running: 1, queued: 0 } },
  sandboxes: { limit: 3, occupancy: { running: 0, queued: 2 } },
};

/** Os limites lidos com a fila de comandos, como a entrada da conexão e a amostra os leem. */
const ALL_JOBS = { ...JOBS, commands: { limit: 4, occupancy: { running: 1, queued: 3 } } };

/** A conta de provedor com o login dado (`null`, conferindo). */
function casa(status: { signedIn: boolean; detail: string } | null) {
  return { kind: 'provider', id: 'codex-casa', provider: 'codex', label: 'Casa', status } as const;
}

const ANA = { kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' } as const;

/** O que a forja responde a cada operação, uma resposta por vez (as que faltam, sem resposta). */
function forja(replies: NonNullable<FleetScript['replies']> = {}): Fleet {
  return new Fleet({
    replies: {
      'forja machine:limits': [LIMITS, LIMITS],
      'forja tests:occupancy': [TESTS, TESTS],
      'forja sandboxes:occupancy': [SANDBOXES, SANDBOXES],
      'forja commands:occupancy': [COMMANDS, COMMANDS],
      'forja connections:list': [LISTED, LISTED],
      'forja connections:status': [SIGNED, SIGNED],
      'forja code-host:describe': [HOST, HOST],
      'forja code-host:list': [HOSTED, HOSTED],
      ...replies,
    },
  });
}

/** Uma chamada à forja, como a frota a anota. */
function on(channel: string, input: unknown = {}): unknown[] {
  return ['call', 'forja', channel, input];
}

/** As chamadas das contas: a lista, a hospedagem e as contas dela, e o login da conta da lista. */
const ACCOUNT_CALLS = [
  on('connections:list'),
  on('code-host:describe'),
  on('code-host:list'),
  on('connections:status', { id: 'codex-casa' }),
];

/** O que um servidor mais velho responde a uma operação que ele não tem. */
function missing(channel: string) {
  return [fail({ code: 'unknown-channel', message: `O servidor não atende ${channel}.` })];
}

/** Uma parte que cai em toda pergunta (seis, mais do que cada caso pede). */
const FALLEN = [OFFLINE, OFFLINE, OFFLINE, OFFLINE, OFFLINE, OFFLINE];

/** O que a primeira amostra pergunta: cada parte e o login da conta da lista. */
const SAMPLED = [
  on('machine:limits'),
  on('tests:occupancy'),
  on('sandboxes:occupancy'),
  on('commands:occupancy'),
  ...ACCOUNT_CALLS,
];

/** A ocupação lida, sem os limites. */
const OCCUPIED = {
  tests: { occupancy: { running: 1, queued: 0 } },
  sandboxes: { occupancy: { running: 0, queued: 2 } },
  commands: { occupancy: { running: 1, queued: 3 } },
};

/** As contas lidas: a de provedor, conectada, e a da hospedagem. */
const ACCOUNTS = [casa({ signedIn: true, detail: 'Conectada.' }), ANA];

describe('DetailsService', () => {
  test('[DETAIL-BUS-U01] each event of the machine rereads only its part; another event rereads nothing', async () => {
    const fleet = forja();
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    expect(fleet.calls).toStrictEqual([on('machine:limits')]);
    details.execute({ machine: 'forja', cause: 'tests:changed' });
    details.execute({ machine: 'forja', cause: 'sandboxes:changed' });
    details.execute({ machine: 'forja', cause: 'chats:changed' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      on('tests:occupancy'),
      on('sandboxes:occupancy'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'chats:changed' })).toStrictEqual({
      jobs: JOBS,
    });
  });

  test('[DETAIL-BUS-U02] a change of the accounts, of the provider or of the code host, rereads the accounts and the login of each', async () => {
    const fleet = forja();
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    expect(fleet.calls).toStrictEqual(ACCOUNT_CALLS);
    details.execute({ machine: 'forja', cause: 'code-host:changed' });
    await settle();
    expect(fleet.calls).toStrictEqual([...ACCOUNT_CALLS, ...ACCOUNT_CALLS]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U03] when the connection comes in, everything is read', async () => {
    const details = new DetailsService(forja());
    expect(details.execute({ machine: 'forja', cause: 'host:restored' })).toStrictEqual({});
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: ALL_JOBS,
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U04] the sample of the overview reads everything only when nothing was read', async () => {
    const fleet = forja();
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      on('tests:occupancy'),
      on('sandboxes:occupancy'),
      on('commands:occupancy'),
      ...ACCOUNT_CALLS,
    ]);
    expect(details.execute({ machine: 'forja', cause: 'sample' })).toStrictEqual({
      jobs: ALL_JOBS,
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U05] the recheck asks the login of each known account of a provider again, without the list, and keeps the last one until the answer', async () => {
    const fleet = forja({ 'forja connections:status': [SIGNED, EXPIRED] });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'recheck' })).toStrictEqual({
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
    await settle();
    expect(fleet.calls).toStrictEqual([
      ...ACCOUNT_CALLS,
      on('connections:status', { id: 'codex-casa' }),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa({ signedIn: false, detail: 'O login expirou.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U06] the accounts show up at once, checking, until the login answers; a login that fails is signed out with the reason', async () => {
    const waiting = new DetailsService(
      new Fleet({
        replies: { 'forja connections:list': [LISTED] },
        silent: ['forja connections:status'],
      }),
    );
    const failing = new DetailsService(
      forja({
        'forja connections:status': [fail({ code: 'server-offline', message: 'A forja caiu.' })],
      }),
    );
    waiting.execute({ machine: 'forja', cause: 'connections:changed' });
    failing.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    expect(waiting.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa(null)],
    });
    expect(failing.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa({ signedIn: false, detail: 'A forja caiu.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U07] a part that fails keeps its last reading (none, the first time), and the others go on', async () => {
    const details = new DetailsService(
      forja({
        'forja machine:limits': [LIMITS, OFFLINE],
        'forja tests:occupancy': [OFFLINE, TESTS],
        'forja sandboxes:occupancy': [SANDBOXES, ok({ running: 2, queued: 0 })],
        'forja connections:list': [LISTED, OFFLINE],
        'forja code-host:list': [HOSTED, ok({ accounts: 'nenhuma' })],
      }),
    );
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    const first = details.execute({ machine: 'forja', cause: 'none' });
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    expect(first).toStrictEqual({
      jobs: { ...ALL_JOBS, tests: { limit: 2, occupancy: null } },
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: {
        ...ALL_JOBS,
        tests: { limit: 2, occupancy: { running: 1, queued: 0 } },
        sandboxes: { limit: 3, occupancy: { running: 2, queued: 0 } },
      },
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U08] an older server, without the operations, leaves those parts out with no error', async () => {
    const details = new DetailsService(
      forja({
        'forja machine:limits': missing('machine:limits'),
        'forja tests:occupancy': missing('tests:occupancy'),
        'forja sandboxes:occupancy': missing('sandboxes:occupancy'),
        'forja commands:occupancy': missing('commands:occupancy'),
        'forja code-host:describe': missing('code-host:describe'),
      }),
    );
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa({ signedIn: true, detail: 'Conectada.' })],
    });
  });

  test('[DETAIL-BUS-U09] a slow part keeps its last reading while it waits, with no deadline, is not asked again before the last question answers, and the late answer lands', async () => {
    const fleet = new Fleet({
      replies: { 'forja machine:limits': [LIMITS, ok({ tests: 5, sandboxes: 6, commands: null })] },
      held: ['forja machine:limits'],
    });
    const details = new DetailsService(fleet);
    expect(details.execute({ machine: 'forja', cause: 'machine:changed' })).toStrictEqual({});
    await settle();
    fleet.free('forja machine:limits');
    await settle();
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: LIMITED,
    });
    expect(fleet.calls).toStrictEqual([on('machine:limits'), on('machine:limits')]);
    fleet.free('forja machine:limits');
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: { tests: { limit: 5, occupancy: null }, sandboxes: { limit: 6, occupancy: null } },
    });
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      on('machine:limits'),
      on('machine:limits'),
    ]);
  });

  test('[DETAIL-BUS-U10] a login that does not answer is not asked again by the recheck: a slow machine does not pile questions up', async () => {
    const fleet = new Fleet({
      replies: { 'forja connections:list': [LISTED] },
      silent: ['forja connections:status'],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    details.execute({ machine: 'forja', cause: 'recheck' });
    details.execute({ machine: 'forja', cause: 'recheck' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      on('connections:list'),
      on('code-host:describe'),
      on('code-host:list'),
      on('connections:status', { id: 'codex-casa' }),
    ]);
  });

  test('[DETAIL-BUS-U11] an event that arrives with the question of its part in the air is asked once more when it answers, and the last answer stays', async () => {
    const fleet = new Fleet({
      replies: {
        'forja tests:occupancy': [ok({ running: 0, queued: 1 }), ok({ running: 1, queued: 0 })],
      },
      held: ['forja tests:occupancy'],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'tests:changed' });
    details.execute({ machine: 'forja', cause: 'tests:changed' });
    details.execute({ machine: 'forja', cause: 'tests:changed' });
    await settle();
    const waiting = [...fleet.calls];
    fleet.free('forja tests:occupancy');
    await settle();
    const again = [...fleet.calls];
    fleet.free('forja tests:occupancy');
    await settle();
    expect(waiting).toStrictEqual([on('tests:occupancy')]);
    expect(again).toStrictEqual([on('tests:occupancy'), on('tests:occupancy')]);
    expect(fleet.calls).toStrictEqual([on('tests:occupancy'), on('tests:occupancy')]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: {
        tests: { occupancy: { running: 1, queued: 0 } },
        sandboxes: { occupancy: null },
      },
    });
  });

  test('[DETAIL-BUS-U12] what an older server does not have is not asked again by the sample, only when the connection comes back', async () => {
    const fleet = forja({
      'forja machine:limits': missing('machine:limits'),
      'forja tests:occupancy': missing('tests:occupancy'),
      'forja sandboxes:occupancy': missing('sandboxes:occupancy'),
      'forja commands:occupancy': missing('commands:occupancy'),
      'forja connections:list': missing('connections:list'),
      'forja code-host:describe': missing('code-host:describe'),
      'forja code-host:list': missing('code-host:list'),
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    const sampled = fleet.calls.length;
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    expect([sampled, fleet.calls.length]).toStrictEqual([7, 14]);
    expect(details.execute({ machine: 'forja', cause: 'sample' })).toStrictEqual({});
  });

  test('[DETAIL-BUS-U13] the recheck forgets the machines that left the fleet', async () => {
    const fleet = forja();
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    const known = details.execute({ machine: 'forja', cause: 'none' });
    details.execute({ machine: 'local', cause: 'recheck' });
    expect(known).toStrictEqual({ jobs: LIMITED });
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({});
  });

  test('[DETAIL-BUS-U14] a slow login check keeps the login it had while it waits (the first one, checking) and shows the late answer when it comes', async () => {
    const fleet = new Fleet({
      replies: {
        'forja connections:list': [LISTED],
        'forja connections:status': [SIGNED, EXPIRED],
      },
      held: ['forja connections:status'],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    const first = details.execute({ machine: 'forja', cause: 'none' });
    fleet.free('forja connections:status');
    await settle();
    details.execute({ machine: 'forja', cause: 'recheck' });
    await settle();
    const waiting = details.execute({ machine: 'forja', cause: 'none' });
    fleet.free('forja connections:status');
    await settle();
    expect(first).toStrictEqual({ accounts: [casa(null)] });
    expect(waiting).toStrictEqual({
      accounts: [casa({ signedIn: true, detail: 'Conectada.' })],
    });
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa({ signedIn: false, detail: 'O login expirou.' })],
    });
  });

  test('[DETAIL-BUS-U15] a login check that fails keeps the login it had, and a list of accounts that fails deletes no account and no login', async () => {
    const fleet = forja({
      'forja connections:list': [LISTED, OFFLINE],
      'forja connections:status': [SIGNED, OFFLINE],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    details.execute({ machine: 'forja', cause: 'recheck' });
    await settle();
    const rechecked = details.execute({ machine: 'forja', cause: 'none' });
    details.execute({ machine: 'forja', cause: 'connections:changed' });
    await settle();
    expect(rechecked).toStrictEqual({
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
    expect(fleet.calls).toStrictEqual([
      ...ACCOUNT_CALLS,
      on('connections:status', { id: 'codex-casa' }),
      on('connections:list'),
      on('code-host:describe'),
      on('code-host:list'),
    ]);
  });

  test('[DETAIL-BUS-U16] an operation the server there no longer has (an older one came back) still clears its part, and a limit not read is left out', async () => {
    const details = new DetailsService(
      forja({
        'forja machine:limits': [LIMITS, ...missing('machine:limits')],
        'forja connections:list': [LISTED, ...missing('connections:list')],
        'forja code-host:describe': [HOST, ...missing('code-host:describe')],
      }),
    );
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: {
        tests: { occupancy: { running: 1, queued: 0 } },
        sandboxes: { occupancy: { running: 0, queued: 2 } },
        commands: { occupancy: { running: 1, queued: 3 } },
      },
    });
  });

  test('[DETAIL-BUS-U17] the sample asks again each part whose read failed fewer than three times in a row, and not the ones with a reading', async () => {
    const fleet = forja({
      'forja machine:limits': [OFFLINE, LIMITS],
      'forja code-host:list': [OFFLINE, HOSTED],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      on('tests:occupancy'),
      on('sandboxes:occupancy'),
      on('commands:occupancy'),
      ...ACCOUNT_CALLS,
      on('machine:limits'),
      on('code-host:describe'),
      on('code-host:list'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: ALL_JOBS,
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U18] limits that could not be read, failed or slow, leave the limit out; no limit stays null', async () => {
    const failing = new DetailsService(forja({ 'forja machine:limits': [OFFLINE] }));
    const slow = new DetailsService(
      new Fleet({
        replies: { 'forja tests:occupancy': [TESTS] },
        silent: ['forja machine:limits'],
      }),
    );
    const loose = new DetailsService(
      forja({ 'forja machine:limits': [ok({ tests: null, sandboxes: 3, commands: null })] }),
    );
    failing.execute({ machine: 'forja', cause: 'machine:changed' });
    failing.execute({ machine: 'forja', cause: 'tests:changed' });
    slow.execute({ machine: 'forja', cause: 'machine:changed' });
    slow.execute({ machine: 'forja', cause: 'tests:changed' });
    loose.execute({ machine: 'forja', cause: 'machine:changed' });
    loose.execute({ machine: 'forja', cause: 'tests:changed' });
    await settle();
    const unknown = {
      jobs: { tests: { occupancy: { running: 1, queued: 0 } }, sandboxes: { occupancy: null } },
    };
    expect(failing.execute({ machine: 'forja', cause: 'none' })).toStrictEqual(unknown);
    expect(slow.execute({ machine: 'forja', cause: 'none' })).toStrictEqual(unknown);
    expect(loose.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: {
        tests: { limit: null, occupancy: { running: 1, queued: 0 } },
        sandboxes: { limit: 3, occupancy: null },
      },
    });
  });

  test('[DETAIL-BUS-U19] when the connection comes back, a part whose question is still in the air is asked again, and the late answer of the old question does not count', async () => {
    const fleet = new Fleet({
      replies: { 'forja machine:limits': [LIMITS, ok({ tests: 5, sandboxes: 6, commands: null })] },
      held: ['forja machine:limits'],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    fleet.free('forja machine:limits');
    await settle();
    const old = details.execute({ machine: 'forja', cause: 'none' });
    fleet.free('forja machine:limits');
    await settle();
    expect(old).toStrictEqual({});
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: { tests: { limit: 5, occupancy: null }, sandboxes: { limit: 6, occupancy: null } },
    });
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      on('machine:limits'),
      on('tests:occupancy'),
      on('sandboxes:occupancy'),
      on('commands:occupancy'),
      on('connections:list'),
      on('code-host:describe'),
      on('code-host:list'),
    ]);
  });

  test('[DETAIL-BUS-U20] a change of the command queue rereads only its occupancy, and its limit comes from the limits of the machine', async () => {
    const fleet = forja();
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'commands:changed' });
    await settle();
    const alone = details.execute({ machine: 'forja', cause: 'none' });
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    expect(fleet.calls).toStrictEqual([on('commands:occupancy'), on('machine:limits')]);
    expect(alone).toStrictEqual({
      jobs: {
        tests: { occupancy: null },
        sandboxes: { occupancy: null },
        commands: { occupancy: { running: 1, queued: 3 } },
      },
    });
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: {
        tests: { limit: 2, occupancy: null },
        sandboxes: { limit: 3, occupancy: null },
        commands: { limit: 4, occupancy: { running: 1, queued: 3 } },
      },
    });
  });

  test('[DETAIL-BUS-U21] a server without the occupancy of the commands leaves only it out, and the sample does not ask it again', async () => {
    const fleet = forja({ 'forja commands:occupancy': missing('commands:occupancy') });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      on('tests:occupancy'),
      on('sandboxes:occupancy'),
      on('commands:occupancy'),
      ...ACCOUNT_CALLS,
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: JOBS,
      accounts: [casa({ signedIn: true, detail: 'Conectada.' }), ANA],
    });
  });

  test('[DETAIL-BUS-U22] a slow command queue is left without a reading while it waits, is not asked again before the last question answers, and the late answer lands', async () => {
    const fleet = new Fleet({
      replies: { 'forja commands:occupancy': [COMMANDS, ok({ running: 0, queued: 0 })] },
      held: ['forja commands:occupancy'],
    });
    const details = new DetailsService(fleet);
    expect(details.execute({ machine: 'forja', cause: 'commands:changed' })).toStrictEqual({});
    await settle();
    expect(details.execute({ machine: 'forja', cause: 'commands:changed' })).toStrictEqual({});
    await settle();
    const waiting = [...fleet.calls];
    fleet.free('forja commands:occupancy');
    await settle();
    expect(waiting).toStrictEqual([on('commands:occupancy')]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: {
        tests: { occupancy: null },
        sandboxes: { occupancy: null },
        commands: { occupancy: { running: 1, queued: 3 } },
      },
    });
  });

  test('[DETAIL-BUS-U23] a part that fails on every read is asked by the first three samples and no longer by the next ones, and the details come without it', async () => {
    const fleet = forja({ 'forja machine:limits': FALLEN });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([...SAMPLED, on('machine:limits'), on('machine:limits')]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: OCCUPIED,
      accounts: ACCOUNTS,
    });
  });

  test('[DETAIL-BUS-U24] with a part at the limit, the others that failed fewer times are still asked by the sample, and the ones read show up', async () => {
    const fleet = forja({
      'forja machine:limits': FALLEN,
      'forja tests:occupancy': [OFFLINE, OFFLINE, TESTS],
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      on('machine:limits'),
      ...SAMPLED,
      on('machine:limits'),
      on('tests:occupancy'),
      on('tests:occupancy'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: OCCUPIED,
      accounts: ACCOUNTS,
    });
  });

  test('[DETAIL-BUS-U25] a part at the limit is asked again by its own event, not by the event of another part, and after it fails the sample tries it up to three failures in a row again', async () => {
    const fleet = forja({ 'forja machine:limits': FALLEN });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'tests:changed' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    const other = [...fleet.calls];
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(other).toStrictEqual([
      ...SAMPLED,
      on('machine:limits'),
      on('machine:limits'),
      on('tests:occupancy'),
    ]);
    expect(fleet.calls).toStrictEqual([
      ...SAMPLED,
      on('machine:limits'),
      on('machine:limits'),
      on('tests:occupancy'),
      on('machine:limits'),
      on('machine:limits'),
      on('machine:limits'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: OCCUPIED,
      accounts: ACCOUNTS,
    });
  });

  test('[DETAIL-BUS-U26] when the connection comes back, a part at the limit is asked again and the next samples try it again', async () => {
    const fleet = forja({ 'forja machine:limits': FALLEN });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'host:restored' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      ...SAMPLED,
      on('machine:limits'),
      on('machine:limits'),
      ...SAMPLED,
      on('machine:limits'),
      on('machine:limits'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: OCCUPIED,
      accounts: ACCOUNTS,
    });
  });

  test('[DETAIL-BUS-U27] the recheck asks once more each part at the limit: one that answers shows up, one that fails again is not asked by the next sample', async () => {
    const fleet = forja({
      'forja machine:limits': [OFFLINE, OFFLINE, OFFLINE, LIMITS],
      'forja tests:occupancy': FALLEN,
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'recheck' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      ...SAMPLED,
      on('machine:limits'),
      on('tests:occupancy'),
      on('machine:limits'),
      on('tests:occupancy'),
      on('connections:status', { id: 'codex-casa' }),
      on('machine:limits'),
      on('tests:occupancy'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: { ...ALL_JOBS, tests: { limit: 2, occupancy: null } },
      accounts: ACCOUNTS,
    });
  });

  test('[DETAIL-BUS-U28] two failures and a read start the count over: a later failure in its event keeps the reading, and neither the sample nor the recheck asks it', async () => {
    const fleet = forja({ 'forja machine:limits': [OFFLINE, OFFLINE, LIMITS, OFFLINE] });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'machine:changed' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'recheck' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      ...SAMPLED,
      on('machine:limits'),
      on('machine:limits'),
      on('machine:limits'),
      on('connections:status', { id: 'codex-casa' }),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: ALL_JOBS,
      accounts: ACCOUNTS,
    });
  });

  test('[DETAIL-BUS-U29] the code host whose accounts fail counts one failure per question, and the accounts of the providers show up', async () => {
    const fleet = forja({
      'forja code-host:describe': [HOST, HOST, HOST],
      'forja code-host:list': FALLEN,
    });
    const details = new DetailsService(fleet);
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    details.execute({ machine: 'forja', cause: 'sample' });
    await settle();
    expect(fleet.calls).toStrictEqual([
      ...SAMPLED,
      on('code-host:describe'),
      on('code-host:list'),
      on('code-host:describe'),
      on('code-host:list'),
    ]);
    expect(details.execute({ machine: 'forja', cause: 'none' })).toStrictEqual({
      jobs: ALL_JOBS,
      accounts: [casa({ signedIn: true, detail: 'Conectada.' })],
    });
  });
});
