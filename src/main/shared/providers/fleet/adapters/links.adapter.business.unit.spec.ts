import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Remote } from '../../../../../shared/schemas/remote.schema';
import { ScriptedMock as Link, type LinkScript } from '../../link/mocks/scripted.mock';
import type { FleetChange } from '../fleet.provider';
import { LinksAdapter, type Line } from './links.adapter';

/** O que o túnel de uma linha diz da última falha (o mesmo que `Line['diagnosis']` devolve). */
type LineFault = NonNullable<ReturnType<Line['diagnosis']>>;

const HERE = { id: 'srv-here', name: 'oficina', version: '1.0.0', build: 'b1' };
const THERE = { id: 'srv-there', name: 'forja', version: '1.0.0', build: 'b1' };

/** O app dono da frota. */
const RELEASE = { version: '1.0.0', development: false };

/** Na versão do app: a local sempre, e uma remota antes de alguma sincronização. */
const IN_STEP = { state: 'current', version: '1.0.0', received: null, total: null, reason: null };

const FORJA: Remote = { id: 'forja', name: 'Forja', host: 'forja.local', user: 'ana', port: 2222 };
const PORAO: Remote = { id: 'porao', name: 'Porão', host: '10.0.0.7', user: null, port: null };

/** As linhas que a fábrica abriu, com a conexão de cada uma e o diagnóstico que o túnel diria. */
interface Lines {
  readonly opened: Remote[];
  readonly links: Link[];
  readonly faults: Map<string, LineFault>;
  /** As máquinas cujo diagnóstico a frota mandou esquecer. */
  readonly forgotten: string[];
  open(remote: Remote): Line;
}

/**
 * Uma fábrica de linhas: cada máquina ganha uma conexão que conecta ao servidor `THERE` (e responde
 * às chamadas o que o roteiro disser).
 */
function lines(replies: LinkScript['replies'] = {}): Lines {
  const opened: Remote[] = [];
  const links: Link[] = [];
  const faults = new Map<string, LineFault>();
  const forgotten: string[] = [];
  return {
    opened,
    links,
    faults,
    forgotten,
    open: (remote) => {
      const link = new Link({ connects: [ok(THERE), ok(THERE)], replies });
      opened.push(remote);
      links.push(link);
      return {
        link,
        diagnosis: () => faults.get(remote.id) ?? null,
        forget: () => {
          forgotten.push(remote.id);
          faults.delete(remote.id);
        },
      };
    },
  };
}

function fleetOf(local: Link, factory: Lines): LinksAdapter {
  return new LinksAdapter({ local, name: 'esta-maquina', open: factory.open, release: RELEASE });
}

const LOCAL_ALONE = {
  id: 'local',
  name: 'esta-maquina',
  local: true,
  address: null,
  state: 'offline',
  error: null,
  server: null,
  focused: true,
  sync: IN_STEP,
};

/** A Forja conectada, como a frota a mostra, com a sincronização dada. */
function forjaWith(sync: object) {
  return {
    id: 'forja',
    name: 'Forja',
    local: false,
    address: 'ana@forja.local:2222',
    state: 'connected',
    error: null,
    server: THERE,
    focused: false,
    sync,
  };
}

describe('LinksAdapter', () => {
  test('[LINKS-BUS-U01] alone, the fleet is this machine, in focus, with the name of the system until the server says its own', async () => {
    const local = new Link({ connects: [ok(HERE)] });
    const fleet = fleetOf(local, lines());
    expect(fleet.states()).toStrictEqual({ ok: true, value: [LOCAL_ALONE] });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
    await local.connect();
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [{ ...LOCAL_ALONE, name: 'oficina', state: 'connected', server: HERE }],
    });
  });

  test('[LINKS-BUS-U02] the state of this machine follows its connection, and a refusal is another protocol', () => {
    const local = new Link();
    const fleet = fleetOf(local, lines());
    local.change({ state: 'connecting', server: null, error: null });
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [{ ...LOCAL_ALONE, state: 'connecting' }],
    });
    local.change({ state: 'refused', server: null, error: 'velho' });
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [{ ...LOCAL_ALONE, state: 'incompatible', error: 'velho' }],
    });
  });

  test('[LINKS-BUS-U03] reconciling opens a connection for each new machine and connects it', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    expect(fleet.sync([FORJA, PORAO])).toStrictEqual({
      ok: true,
      value: { opened: ['forja', 'porao'], closed: [] },
    });
    expect(factory.opened).toStrictEqual([FORJA, PORAO]);
    expect(factory.links.map((link) => link.calls)).toStrictEqual([[['connect']], [['connect']]]);
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'connected',
          error: null,
          server: THERE,
          focused: false,
          sync: IN_STEP,
        },
        {
          id: 'porao',
          name: 'Porão',
          local: false,
          address: '10.0.0.7',
          state: 'connected',
          error: null,
          server: THERE,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U04] reconciling again with the same list opens and closes nothing', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    expect(fleet.sync([FORJA])).toStrictEqual({ ok: true, value: { opened: [], closed: [] } });
    expect(factory.opened).toStrictEqual([FORJA]);
    expect(factory.links.map((link) => link.calls)).toStrictEqual([[['connect']]]);
  });

  test('[LINKS-BUS-U05] a machine that left the list has its connection closed', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA, PORAO]);
    expect(fleet.sync([PORAO])).toStrictEqual({
      ok: true,
      value: { opened: [], closed: ['forja'] },
    });
    expect(factory.links.map((link) => link.calls)).toStrictEqual([
      [['connect'], ['close']],
      [['connect']],
    ]);
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'porao',
          name: 'Porão',
          local: false,
          address: '10.0.0.7',
          state: 'connected',
          error: null,
          server: THERE,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U06] a machine that changed address is closed and opened again, at the new one', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    const moved: Remote = { ...FORJA, port: 22 };
    fleet.sync([FORJA]);
    expect(fleet.sync([moved])).toStrictEqual({
      ok: true,
      value: { opened: ['forja'], closed: ['forja'] },
    });
    expect(factory.opened).toStrictEqual([FORJA, moved]);
    expect(factory.links.map((link) => link.calls)).toStrictEqual([
      [['connect'], ['close']],
      [['connect']],
    ]);
  });

  test('[LINKS-BUS-U07] a machine that only changed name keeps its connection and shows the new name', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    const changes: FleetChange[] = [];
    fleet.sync([FORJA]);
    fleet.watch((change) => changes.push(change));
    expect(fleet.sync([{ ...FORJA, name: 'Bigorna' }])).toStrictEqual({
      ok: true,
      value: { opened: [], closed: [] },
    });
    expect(factory.links.map((link) => link.calls)).toStrictEqual([[['connect']]]);
    expect(changes).toStrictEqual(['state']);
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Bigorna',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'connected',
          error: null,
          server: THERE,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U08] a remote can never take the id of this machine', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    expect(fleet.sync([{ ...FORJA, id: 'local' }])).toStrictEqual({
      ok: true,
      value: { opened: [], closed: [] },
    });
    expect(factory.opened).toStrictEqual([]);
    expect(fleet.states()).toStrictEqual({ ok: true, value: [LOCAL_ALONE] });
  });

  test('[LINKS-BUS-U09] without a way to open remotes (the web mode), the fleet stays with this machine', () => {
    const fleet = new LinksAdapter({ local: new Link(), name: 'esta-maquina', release: RELEASE });
    expect(fleet.sync([FORJA])).toStrictEqual({ ok: true, value: { opened: [], closed: [] } });
    expect(fleet.states()).toStrictEqual({ ok: true, value: [LOCAL_ALONE] });
    expect(fleet.focus('forja')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina forja não está ligada a esta interface.' },
    });
  });

  test('[LINKS-BUS-U10] the focus moves to a machine of the fleet, and the watchers hear it once', () => {
    const fleet = fleetOf(new Link(), lines());
    fleet.sync([FORJA]);
    const changes: FleetChange[] = [];
    expect(fleet.watch((change) => changes.push(change))).toStrictEqual({ ok: true, value: true });
    expect(fleet.focus('forja')).toStrictEqual({ ok: true, value: 'forja' });
    expect(fleet.focus('forja')).toStrictEqual({ ok: true, value: 'forja' });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'forja' });
    expect(changes).toStrictEqual(['focus']);
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        { ...LOCAL_ALONE, focused: false },
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'connected',
          error: null,
          server: THERE,
          focused: true,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U11] a machine that is not in the fleet cannot be put in focus', () => {
    const fleet = fleetOf(new Link(), lines());
    const changes: FleetChange[] = [];
    fleet.watch((change) => changes.push(change));
    expect(fleet.focus('sumida')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não está ligada a esta interface.' },
    });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
    expect(changes).toStrictEqual([]);
  });

  test('[LINKS-BUS-U12] when the machine in focus leaves the list, the focus goes back to this machine', () => {
    const fleet = fleetOf(new Link(), lines());
    fleet.sync([FORJA, PORAO]);
    fleet.focus('forja');
    const changes: FleetChange[] = [];
    fleet.watch((change) => changes.push(change));
    fleet.sync([PORAO]);
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
    expect(changes).toStrictEqual(['focus', 'state']);
  });

  test('[LINKS-BUS-U13] the machine in focus that changed address stays in focus, on the new connection', async () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    fleet.focus('forja');
    fleet.sync([{ ...FORJA, host: 'forja.example.com' }]);
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'forja' });
    await fleet.call(null, 'chats:list', {});
    expect(factory.links.map((link) => link.calls)).toStrictEqual([
      [['connect'], ['close']],
      [['connect'], ['call', 'chats:list', {}]],
    ]);
  });

  test('[LINKS-BUS-U14] a call goes to the machine given, or to the one in focus', async () => {
    const local = new Link({ replies: { 'chats:list': [ok('daqui'), ok('daqui de novo')] } });
    const factory = lines();
    const fleet = fleetOf(local, factory);
    fleet.sync([FORJA]);
    expect(await fleet.call(null, 'chats:list', { a: 1 })).toStrictEqual({
      ok: true,
      value: 'daqui',
    });
    fleet.focus('forja');
    expect(await fleet.call(null, 'chats:list', { a: 2 })).toStrictEqual({
      ok: false,
      error: { code: 'no-reply', message: 'Sem resposta para chats:list.' },
    });
    expect(await fleet.call('local', 'chats:list', { a: 3 })).toStrictEqual({
      ok: true,
      value: 'daqui de novo',
    });
    expect(local.calls).toStrictEqual([
      ['call', 'chats:list', { a: 1 }],
      ['call', 'chats:list', { a: 3 }],
    ]);
    expect(factory.links.map((link) => link.calls)).toStrictEqual([
      [['connect'], ['call', 'chats:list', { a: 2 }]],
    ]);
  });

  test('[LINKS-BUS-U15] a call to a machine that is not in the fleet is not-found', async () => {
    const fleet = fleetOf(new Link(), lines());
    expect(await fleet.call('sumida', 'chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não está ligada a esta interface.' },
    });
  });

  test('[LINKS-BUS-U16] each event comes with the machine it came from', () => {
    const local = new Link();
    const factory = lines();
    const fleet = fleetOf(local, factory);
    fleet.sync([FORJA]);
    const heard: unknown[] = [];
    expect(
      fleet.listen((machine, channel, data) => heard.push([machine, channel, data])),
    ).toStrictEqual({ ok: true, value: true });
    local.push('host:restored', {});
    factory.links.at(0)?.push('chats:changed', { id: 'c1' });
    expect(heard).toStrictEqual([
      ['local', 'host:restored', {}],
      ['forja', 'chats:changed', { id: 'c1' }],
    ]);
  });

  test('[LINKS-BUS-U17] what still arrives from a connection that left the fleet is left aside', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    fleet.sync([{ ...FORJA, port: 22 }]);
    const heard: unknown[] = [];
    const changes: FleetChange[] = [];
    fleet.listen((machine, channel, data) => heard.push([machine, channel, data]));
    fleet.watch((change) => changes.push(change));
    factory.links.at(0)?.push('chats:changed', { id: 'velho' });
    factory.links.at(0)?.change({ state: 'offline', server: null, error: null });
    factory.links.at(1)?.push('chats:changed', { id: 'novo' });
    expect(heard).toStrictEqual([['forja', 'chats:changed', { id: 'novo' }]]);
    expect(changes).toStrictEqual([]);
  });

  test('[LINKS-BUS-U18] a connection that changes state is told to the watchers, this machine or a remote', () => {
    const local = new Link();
    const factory = lines();
    const fleet = fleetOf(local, factory);
    fleet.sync([FORJA]);
    const changes: FleetChange[] = [];
    fleet.watch((change) => changes.push(change));
    local.change({ state: 'connected', server: HERE, error: null });
    factory.links.at(0)?.change({ state: 'connecting', server: THERE, error: null });
    expect(changes).toStrictEqual(['state', 'state']);
  });

  test('[LINKS-BUS-U19] a remote out of the air shows what the tunnel said of the last try', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    factory.faults.set('forja', {
      state: 'unauthorized',
      detail: 'ana@forja.local: Permission denied (publickey).',
    });
    factory.links.at(0)?.change({ state: 'offline', server: null, error: 'socket hang up' });
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'unauthorized',
          error: 'ana@forja.local: Permission denied (publickey).',
          server: null,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U20] a remote trying again keeps the fault of the last try; without one, it is connecting', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA, PORAO]);
    factory.faults.set('forja', {
      state: 'stopped',
      detail: 'O servidor do Verbo não está rodando.',
    });
    factory.links.at(0)?.change({ state: 'connecting', server: null, error: 'socket hang up' });
    factory.links.at(1)?.change({ state: 'connecting', server: null, error: null });
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'stopped',
          error: 'O servidor do Verbo não está rodando.',
          server: null,
          focused: false,
          sync: IN_STEP,
        },
        {
          id: 'porao',
          name: 'Porão',
          local: false,
          address: '10.0.0.7',
          state: 'connecting',
          error: null,
          server: null,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U21] a connected remote ignores an old fault, and a refused one is another protocol', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA, PORAO]);
    factory.faults.set('forja', { state: 'offline', detail: 'Connection refused' });
    factory.faults.set('porao', { state: 'offline', detail: 'Connection refused' });
    factory.links
      .at(1)
      ?.change({ state: 'refused', server: null, error: 'O servidor fala outro protocolo.' });
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'connected',
          error: null,
          server: THERE,
          focused: false,
          sync: IN_STEP,
        },
        {
          id: 'porao',
          name: 'Porão',
          local: false,
          address: '10.0.0.7',
          state: 'incompatible',
          error: 'O servidor fala outro protocolo.',
          server: null,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U22] the address is written in full: the user, the host and the port, an IPv6 in brackets', () => {
    const fleet = fleetOf(new Link(), lines());
    fleet.sync([
      { id: 'a', name: 'A', host: 'forja', user: null, port: null },
      { id: 'b', name: 'B', host: 'forja', user: 'ana', port: null },
      { id: 'c', name: 'C', host: 'fd00::7', user: 'ana', port: 2222 },
      { id: 'd', name: 'D', host: 'fd00::7', user: null, port: null },
    ]);
    const states = fleet.states();
    expect(states.ok && states.value.map((machine) => machine.address)).toStrictEqual([
      null,
      'forja',
      'ana@forja',
      'ana@[fd00::7]:2222',
      'fd00::7',
    ]);
  });

  test('[LINKS-BUS-U23] reconnecting tries the connection of a remote again now', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    expect(fleet.reconnect('forja')).toStrictEqual({ ok: true, value: 'forja' });
    expect(factory.links.map((link) => link.calls)).toStrictEqual([[['connect'], ['connect']]]);
  });

  test('[LINKS-BUS-U26] reconnecting forgets what the tunnel said of the last try: the machine shows as arriving at once, and the watchers hear it', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    factory.faults.set('forja', {
      state: 'unauthorized',
      detail: 'ana@forja.local: Permission denied (publickey).',
    });
    factory.links.at(0)?.change({ state: 'connecting', server: null, error: null });
    const changes: FleetChange[] = [];
    fleet.watch((change) => changes.push(change));
    fleet.reconnect('forja');
    factory.links.at(0)?.change({ state: 'connecting', server: null, error: null });
    expect(factory.forgotten).toStrictEqual(['forja']);
    expect(changes).toStrictEqual(['state', 'state']);
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'connecting',
          error: null,
          server: null,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U27] a call to a remote out of the air fails at once, saying which machine and why, without reaching the connection', async () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA, PORAO]);
    fleet.focus('forja');
    factory.faults.set('forja', { state: 'stopped', detail: 'O servidor não está rodando lá.' });
    factory.links.at(0)?.change({ state: 'connecting', server: null, error: 'socket hang up' });
    factory.links.at(1)?.change({ state: 'offline', server: null, error: null });
    expect(await fleet.call(null, 'chats:list', {})).toStrictEqual({
      ok: false,
      error: {
        code: 'server-offline',
        message: 'A máquina Forja está fora do ar: O servidor não está rodando lá.',
      },
    });
    expect(await fleet.call('porao', 'chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A máquina Porão está fora do ar.' },
    });
    expect(factory.links.map((link) => link.calls)).toStrictEqual([[['connect']], [['connect']]]);
  });

  test('[LINKS-BUS-U28] a remote still arriving is asked, and when the connection gives up the failure says which machine', async () => {
    const waited = fail({
      code: 'server-offline',
      message: 'O servidor do Verbo não está respondendo.',
    });
    const factory = lines({
      'chats:list': [waited],
      'chats:get': [fail({ code: 'not-found', message: 'x' })],
    });
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    factory.links.at(0)?.change({ state: 'connecting', server: null, error: null });
    expect(await fleet.call('forja', 'chats:list', {})).toStrictEqual({
      ok: false,
      error: {
        code: 'server-offline',
        message: 'A máquina Forja está fora do ar: O servidor do Verbo não está respondendo.',
      },
    });
    expect(await fleet.call('forja', 'chats:get', {})).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'x' },
    });
    expect(factory.links.map((link) => link.calls)).toStrictEqual([
      [['connect'], ['call', 'chats:list', {}], ['call', 'chats:get', {}]],
    ]);
  });

  test('[LINKS-BUS-U29] this machine keeps waiting for its connection: its failure comes back as it is', async () => {
    const waited = fail({
      code: 'server-offline',
      message: 'O servidor do Verbo não está respondendo.',
    });
    const local = new Link({ replies: { 'chats:list': [waited] } });
    const fleet = fleetOf(local, lines());
    expect(await fleet.call(null, 'chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
    expect(local.calls).toStrictEqual([['call', 'chats:list', {}]]);
  });

  test('[LINKS-BUS-U30] a remote trying again after a failure the tunnel did not explain is offline, with what the connection said', () => {
    const factory = lines();
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    factory.links
      .at(0)
      ?.change({ state: 'connecting', server: null, error: 'O cliente não se apresentou.' });
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'forja',
          name: 'Forja',
          local: false,
          address: 'ana@forja.local:2222',
          state: 'offline',
          error: 'O cliente não se apresentou.',
          server: null,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U31] closing hangs up every remote, puts this machine back in focus and tells the watchers', () => {
    const local = new Link();
    const factory = lines();
    const fleet = fleetOf(local, factory);
    fleet.sync([FORJA, PORAO]);
    fleet.focus('porao');
    const changes: FleetChange[] = [];
    fleet.watch((change) => changes.push(change));
    expect(fleet.close()).toStrictEqual({ ok: true, value: 2 });
    expect(factory.links.map((link) => link.calls)).toStrictEqual([
      [['connect'], ['close']],
      [['connect'], ['close']],
    ]);
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
    expect(fleet.states()).toStrictEqual({ ok: true, value: [LOCAL_ALONE] });
    expect(changes).toStrictEqual(['focus', 'state']);
    expect(fleet.close()).toStrictEqual({ ok: true, value: 0 });
    expect(changes).toStrictEqual(['focus', 'state']);
    expect(local.calls).toStrictEqual([]);
  });

  test('[LINKS-BUS-U24] this machine is never reconnected by hand, and an unknown one is not-found', () => {
    const local = new Link();
    const fleet = fleetOf(local, lines());
    expect(fleet.reconnect('local')).toStrictEqual({
      ok: false,
      error: {
        code: 'unavailable',
        message: 'A conexão com esta máquina volta sozinha: só uma remota é reconectada.',
      },
    });
    expect(fleet.reconnect('sumida')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não está ligada a esta interface.' },
    });
    expect(local.calls).toStrictEqual([]);
  });

  test('[LINKS-BUS-U25] a connection that cannot say how it is fails the states (this machine) or shows as offline (a remote)', () => {
    const broken = fail({ code: 'boom', message: 'b' });
    expect(fleetOf(new Link({ status: broken }), lines()).states()).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
    const fleet = new LinksAdapter({
      local: new Link(),
      name: 'esta-maquina',
      open: () => ({
        link: new Link({ status: broken }),
        diagnosis: () => null,
        forget: () => {},
      }),
      release: RELEASE,
    });
    fleet.sync([PORAO]);
    expect(fleet.states()).toStrictEqual({
      ok: true,
      value: [
        LOCAL_ALONE,
        {
          id: 'porao',
          name: 'Porão',
          local: false,
          address: '10.0.0.7',
          state: 'offline',
          error: 'b',
          server: null,
          focused: false,
          sync: IN_STEP,
        },
      ],
    });
  });

  test('[LINKS-BUS-U32] a remote whose connection gave up waiting fails saying which machine', async () => {
    const gaveUp = fail({
      code: 'server-unreachable',
      message: 'O servidor do Verbo não está respondendo.',
    });
    const factory = lines({ 'chats:list': [gaveUp] });
    const fleet = fleetOf(new Link(), factory);
    fleet.sync([FORJA]);
    factory.links.at(0)?.change({ state: 'connecting', server: null, error: null });
    expect(await fleet.call('forja', 'chats:list', {})).toStrictEqual({
      ok: false,
      error: {
        code: 'server-offline',
        message: 'A máquina Forja está fora do ar: O servidor do Verbo não está respondendo.',
      },
    });
  });

  test('[LINKS-BUS-U33] the fleet says the app that owns it: its version and whether it is the development one', () => {
    const dev = { version: '1.1.0-dev', development: true };
    expect(fleetOf(new Link(), lines()).release()).toStrictEqual(ok(RELEASE));
    expect(
      new LinksAdapter({ local: new Link(), name: 'x', release: dev }).release(),
    ).toStrictEqual(ok(dev));
  });

  test('[LINKS-BUS-U34] the sync marked for a remote shows in its state, and the watchers hear it; this machine and an unknown one cannot be marked', () => {
    const fleet = fleetOf(new Link(), lines());
    fleet.sync([FORJA]);
    const changes: FleetChange[] = [];
    fleet.watch((change) => changes.push(change));
    const waiting = { ...IN_STEP, state: 'waiting' } as const;
    expect(fleet.mark('forja', waiting)).toStrictEqual(ok(waiting));
    expect(fleet.states()).toStrictEqual(ok([LOCAL_ALONE, forjaWith(waiting)]));
    expect(fleet.mark('local', waiting).ok).toBe(false);
    expect(fleet.mark('sumida', waiting)).toStrictEqual(
      fail({ code: 'not-found', message: 'A máquina sumida não está ligada a esta interface.' }),
    );
    expect(changes).toStrictEqual(['state']);
  });

  test('[LINKS-BUS-U35] a remote that leaves the list (or the fleet that closes) forgets its sync: back, it is in step again', () => {
    const fleet = fleetOf(new Link(), lines());
    fleet.sync([FORJA]);
    fleet.mark('forja', { ...IN_STEP, state: 'failed', reason: 'contested' });
    fleet.sync([]);
    fleet.sync([FORJA]);
    expect(fleet.states()).toStrictEqual(ok([LOCAL_ALONE, forjaWith(IN_STEP)]));
    fleet.mark('forja', { ...IN_STEP, state: 'syncing' });
    fleet.close();
    fleet.sync([FORJA]);
    expect(fleet.states()).toStrictEqual(ok([LOCAL_ALONE, forjaWith(IN_STEP)]));
  });
});
