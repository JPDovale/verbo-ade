import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import {
  ScriptedMock as Fleet,
  type FleetScript,
} from '../../../shared/providers/fleet/mocks/scripted.mock';
import { RecordedMock } from '../../../shared/providers/ipc/mocks/recorded.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { MarksService } from './marks.service';

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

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
  ...HERE,
  id: 'forja',
  name: 'Forja',
  local: false,
  address: 'ana@forja',
  server: { id: 'srv-far', name: 'forja', version: '1.0.0', build: 'b1' },
  focused: false,
};

const SHOP = '/srv/loja';
const BLOG = '/srv/blog';
const API = '/repos/api';

const RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;

/** Um chat da pasta dada (a Pessoal, sem ela). */
function chatOf(id: string, project?: string) {
  return { id, title: id, runtime: RUNTIME, createdAt: '2026-12-17T09:00:00.000Z', project };
}

/** Os chats, como `chats:list` os responde. */
function listed(...chats: ReturnType<typeof chatOf>[]) {
  return ok({ chats, invalid: [] });
}

/** O estado de cada chat (pelo id), como `chats:statuses` o responde. */
function statuses(of: Readonly<Record<string, string>>) {
  return ok({
    chats: Object.entries(of).map(([id, status]) => ({
      id,
      status,
      busy: false,
      blocked: null,
      lastAt: '2026-12-17T09:00:00.000Z',
    })),
  });
}

/** Os projetos abertos (pelo caminho; com `primary`, pasta de outro) e os que não se descreveram. */
function opened(projects: readonly { path: string; primary?: string }[], invalid: unknown[] = []) {
  return ok({
    projects: projects.map((one) => ({ ...one, name: one.path, person: null })),
    invalid,
  });
}

/** Um sandbox da pasta `project`, na pasta `path`. */
function sandboxOf(project: string, path: string) {
  return {
    id: path.slice(path.lastIndexOf('/') + 1),
    kind: 'sandbox',
    project,
    name: 'Sandbox',
    path,
    from: 'main',
    branch: null,
    ports: {},
    status: 'stopped',
    url: null,
    error: null,
  };
}

/** Os sandboxes, como `sandboxes:list` os responde. */
function sandboxes(...list: ReturnType<typeof sandboxOf>[]) {
  return ok({ sandboxes: list, limits: {} });
}

/** As pastas do `verbo.yaml` de uma raiz (`null`: o clone não está nesta máquina). */
function folders(...paths: (string | null)[]) {
  return ok({
    folders: paths.map((path) => ({ remote: 'git@forja:api.git', name: 'api', path })),
    primary: null,
  });
}

const NONE = sandboxes();
const BROKEN = fail({ code: 'io-failed', message: 'não deu' });

/** A forja respondendo o dado por canal (uma resposta por leitura), com a frota dela e da local. */
function forja(replies: NonNullable<FleetScript['replies']>, script: FleetScript = {}) {
  return new Fleet({
    states: ok([HERE, FAR]),
    replies: Object.fromEntries(
      Object.entries(replies).map(([channel, answers]) => [`forja ${channel}`, answers]),
    ),
    ...script,
  });
}

/** Uma chamada à forja, como a frota a anota. */
function on(channel: string, input: unknown = {}): unknown[] {
  return ['call', 'forja', channel, input];
}

/** As perguntas de uma leitura: os chats, o estado deles, os projetos e os sandboxes. */
const READING = [on('chats:list'), on('chats:statuses'), on('projects:list'), on('sandboxes:list')];

const MARKED = { channel: 'remotes:marked', data: {} };

/** Um evento da forja que não muda as marcas: devolve o que já se sabe, sem reler. */
function known(service: MarksService) {
  return service.execute({ kind: 'event', machine: 'forja', channel: 'machine:changed' });
}

/** Um evento da forja. */
function pushed(service: MarksService, channel: string) {
  return service.execute({ kind: 'event', machine: 'forja', channel });
}

describe('MarksService', () => {
  test('[MARK1-BUS-U01] a chats:changed of a machine out of focus reads it and tells the windows: an approval, a question and an unread chat, each on its context', async () => {
    const fleet = forja({
      'chats:list': [
        listed(chatOf('a', SHOP), chatOf('b', BLOG), chatOf('c'), chatOf('d', SHOP), chatOf('e')),
      ],
      'chats:statuses': [
        statuses({ a: 'approval', b: 'question', c: 'unread', d: 'working', e: 'read' }),
      ],
      'projects:list': [opened([{ path: SHOP }, { path: BLOG }])],
      'sandboxes:list': [NONE],
    });
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, new EndlessMock([5_000]));
    expect(pushed(service, 'chats:changed')).toStrictEqual(ok({ machines: [] }));
    await settle();
    expect(ipc.sent).toStrictEqual([MARKED]);
    expect(fleet.calls).toStrictEqual(READING);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          {
            machine: 'forja',
            status: 'approval',
            contexts: [
              { key: '', status: 'unread' },
              { key: BLOG, status: 'question' },
              { key: SHOP, status: 'approval' },
            ],
          },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U02] each context shows the most urgent of its chats, and the machine the most urgent of its contexts: an approval, then a question, then unread', async () => {
    const chats = listed(chatOf('a', SHOP), chatOf('b', SHOP), chatOf('c'), chatOf('d', BLOG));
    const fleet = forja({
      'chats:list': [chats, chats],
      'chats:statuses': [
        statuses({ a: 'unread', b: 'question', c: 'unread', d: 'unread' }),
        statuses({ a: 'approval', b: 'question', c: 'unread', d: 'question' }),
      ],
      'projects:list': [opened([{ path: SHOP }, { path: BLOG }]), opened([{ path: SHOP }])],
      'sandboxes:list': [NONE, NONE],
    });
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          {
            machine: 'forja',
            status: 'question',
            contexts: [
              { key: '', status: 'unread' },
              { key: BLOG, status: 'unread' },
              { key: SHOP, status: 'question' },
            ],
          },
        ],
      }),
    );
    pushed(service, 'chats:changed');
    await settle();
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          {
            machine: 'forja',
            status: 'approval',
            contexts: [
              { key: '', status: 'unread' },
              { key: SHOP, status: 'approval' },
            ],
          },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U03] a chat with no folder is of the personal context, the root of an open project of its own, and a project that is a folder of another of its primary, even with the sandboxes failing', async () => {
    const fleet = forja({
      'chats:list': [listed(chatOf('p'), chatOf('r', BLOG), chatOf('s', API))],
      'chats:statuses': [statuses({ p: 'approval', r: 'unread', s: 'question' })],
      'projects:list': [opened([{ path: SHOP }, { path: BLOG }, { path: API, primary: SHOP }])],
      'sandboxes:list': [BROKEN],
    });
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(fleet.calls).toStrictEqual(READING);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          {
            machine: 'forja',
            status: 'approval',
            contexts: [
              { key: '', status: 'approval' },
              { key: BLOG, status: 'unread' },
              { key: SHOP, status: 'question' },
            ],
          },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U04] a chat in a sandbox of a root is of that root, and one in a folder of the verbo.yaml of a root (read only then) of that root', async () => {
    const fleet = forja({
      'chats:list': [listed(chatOf('x', '/sb/login'), chatOf('y', API))],
      'chats:statuses': [statuses({ x: 'question', y: 'unread' })],
      'projects:list': [opened([{ path: SHOP }, { path: BLOG }])],
      'sandboxes:list': [sandboxes(sandboxOf(SHOP, '/sb/login'))],
      'projects:folders': [folders(), folders(API)],
    });
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(fleet.calls).toStrictEqual([
      ...READING,
      on('projects:folders', { path: SHOP }),
      on('projects:folders', { path: BLOG }),
    ]);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          {
            machine: 'forja',
            status: 'question',
            contexts: [
              { key: BLOG, status: 'unread' },
              { key: SHOP, status: 'question' },
            ],
          },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U05] a chat in a sandbox of a folder of the verbo.yaml is of the root of that folder', async () => {
    const fleet = forja({
      'chats:list': [listed(chatOf('z', '/sb/api-login'))],
      'chats:statuses': [statuses({ z: 'approval' })],
      'projects:list': [opened([{ path: SHOP }])],
      'sandboxes:list': [sandboxes(sandboxOf(API, '/sb/api-login'))],
      'projects:folders': [folders(API)],
    });
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'approval', contexts: [{ key: SHOP, status: 'approval' }] },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U06] a folder of the verbo.yaml with no path (its clone is not on the machine) owns nothing, and a path of no context marks nothing', async () => {
    const fleet = forja({
      'chats:list': [listed(chatOf('y', API), chatOf('o', '/srv/outro'), chatOf('c'))],
      'chats:statuses': [statuses({ y: 'approval', o: 'question', c: 'unread' })],
      'projects:list': [opened([{ path: SHOP }])],
      'sandboxes:list': [NONE],
      'projects:folders': [folders(null)],
    });
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'unread', contexts: [{ key: '', status: 'unread' }] },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U07] the owner is unknown, and the chat marks nothing, with the sandboxes failing, with the folders of a root failing or with a project that did not describe itself', async () => {
    const chats = listed(chatOf('y', API), chatOf('c'));
    const states = statuses({ y: 'approval', c: 'unread' });
    const personal = ok({
      machines: [{ machine: 'forja', status: 'unread', contexts: [{ key: '', status: 'unread' }] }],
    });
    const blind = new MarksService(
      forja({
        'chats:list': [chats],
        'chats:statuses': [states],
        'projects:list': [opened([{ path: SHOP }])],
        'sandboxes:list': [BROKEN],
      }),
      new RecordedMock(),
      new EndlessMock([5_000]),
    );
    const lost = new MarksService(
      forja({
        'chats:list': [chats],
        'chats:statuses': [states],
        'projects:list': [opened([{ path: SHOP }, { path: BLOG }])],
        'sandboxes:list': [NONE],
        'projects:folders': [folders(), BROKEN],
      }),
      new RecordedMock(),
      new EndlessMock([5_000]),
    );
    const invalid = new MarksService(
      forja({
        'chats:list': [chats],
        'chats:statuses': [states],
        'projects:list': [
          opened([{ path: SHOP }], [{ scope: 'project', path: '/srv/velho', message: 'não abre' }]),
        ],
        'sandboxes:list': [NONE],
        'projects:folders': [folders()],
      }),
      new RecordedMock(),
      new EndlessMock([5_000]),
    );
    pushed(blind, 'chats:changed');
    pushed(lost, 'chats:changed');
    pushed(invalid, 'chats:changed');
    await settle();
    expect(known(blind)).toStrictEqual(personal);
    expect(known(lost)).toStrictEqual(personal);
    expect(known(invalid)).toStrictEqual(personal);
  });

  test('[MARK1-BUS-U08] a sandboxes:changed of the machine reads it again', async () => {
    const chats = listed(chatOf('x', '/sb/login'));
    const fleet = forja({
      'chats:list': [chats, chats],
      'chats:statuses': [statuses({ x: 'question' }), statuses({ x: 'question' })],
      'projects:list': [opened([{ path: SHOP }]), opened([{ path: SHOP }])],
      'sandboxes:list': [NONE, sandboxes(sandboxOf(SHOP, '/sb/login'))],
      'projects:folders': [folders()],
    });
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(known(service)).toStrictEqual(ok({ machines: [] }));
    pushed(service, 'sandboxes:changed');
    await settle();
    expect(ipc.sent).toStrictEqual([MARKED]);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'question', contexts: [{ key: SHOP, status: 'question' }] },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U09] a reading with the chat already seen takes its context off and tells the windows', async () => {
    const chats = listed(chatOf('a', SHOP), chatOf('c'));
    const fleet = forja({
      'chats:list': [chats, chats],
      'chats:statuses': [
        statuses({ a: 'unread', c: 'question' }),
        statuses({ a: 'read', c: 'question' }),
      ],
      'projects:list': [opened([{ path: SHOP }]), opened([{ path: SHOP }])],
      'sandboxes:list': [NONE, NONE],
    });
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    pushed(service, 'chats:changed');
    await settle();
    expect(ipc.sent).toStrictEqual([MARKED, MARKED]);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'question', contexts: [{ key: '', status: 'question' }] },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U10] a machine that is no longer connected is forgotten at once, which tells the windows; when its connection comes back, it is read again', async () => {
    const chats = listed(chatOf('a', SHOP));
    const fleet = forja(
      {
        'chats:list': [chats, chats],
        'chats:statuses': [statuses({ a: 'approval' }), statuses({ a: 'unread' })],
        'projects:list': [opened([{ path: SHOP }]), opened([{ path: SHOP }])],
        'sandboxes:list': [NONE, NONE],
      },
      { states: ok([HERE, { ...FAR, state: 'offline', error: 'ssh: timed out' }]) },
    );
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(service.execute({ kind: 'fleet' })).toStrictEqual(ok({ machines: [] }));
    expect(ipc.sent).toStrictEqual([MARKED, MARKED]);
    expect(known(service)).toStrictEqual(ok({ machines: [] }));
    pushed(service, 'host:restored');
    await settle();
    expect(fleet.calls).toStrictEqual([...READING, ...READING]);
    expect(ipc.sent).toStrictEqual([MARKED, MARKED, MARKED]);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'unread', contexts: [{ key: SHOP, status: 'unread' }] },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U11] an older server (with no chats:statuses) or an answer that does not read leaves the machine with no marks and no error; a failing projects:list only makes the owner of a project unknown', async () => {
    const chats = listed(chatOf('a', SHOP), chatOf('c'));
    const states = statuses({ a: 'approval', c: 'unread' });
    const older = forja({
      'chats:list': [chats],
      'chats:statuses': [fail({ code: 'unknown-operation', message: 'Sem chats:statuses.' })],
      'projects:list': [opened([{ path: SHOP }])],
      'sandboxes:list': [NONE],
    });
    const garbled = forja({
      'chats:list': [ok({ chats: 'nenhum' })],
      'chats:statuses': [states],
      'projects:list': [opened([{ path: SHOP }])],
      'sandboxes:list': [NONE],
    });
    const projectless = forja({
      'chats:list': [chats],
      'chats:statuses': [states],
      'projects:list': [fail({ code: 'unknown-operation', message: 'Sem projects:list.' })],
      'sandboxes:list': [NONE],
    });
    const ipc = new RecordedMock();
    const first = new MarksService(older, ipc, new EndlessMock([5_000]));
    const second = new MarksService(garbled, ipc, new EndlessMock([5_000]));
    const third = new MarksService(projectless, ipc, new EndlessMock([5_000]));
    expect(pushed(first, 'chats:changed')).toStrictEqual(ok({ machines: [] }));
    expect(pushed(second, 'chats:changed')).toStrictEqual(ok({ machines: [] }));
    pushed(third, 'chats:changed');
    await settle();
    expect(known(first)).toStrictEqual(ok({ machines: [] }));
    expect(known(second)).toStrictEqual(ok({ machines: [] }));
    expect(known(third)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'unread', contexts: [{ key: '', status: 'unread' }] },
        ],
      }),
    );
    expect(ipc.sent).toStrictEqual([MARKED]);
  });

  test('[MARK1-BUS-U12] a question past its deadline leaves the machine with no marks, and no other is asked while it has not answered', async () => {
    const timer = new InstantMock();
    const fleet = forja(
      {
        'chats:statuses': [statuses({ a: 'approval' })],
        'projects:list': [opened([])],
        'sandboxes:list': [NONE],
      },
      { silent: ['forja chats:list'] },
    );
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, timer);
    pushed(service, 'chats:changed');
    await settle();
    pushed(service, 'chats:changed');
    await settle();
    expect(timer.sleeps).toStrictEqual([5_000, 5_000, 5_000, 5_000]);
    expect(fleet.calls).toStrictEqual(READING);
    expect(known(service)).toStrictEqual(ok({ machines: [] }));
    expect(ipc.sent).toStrictEqual([]);
  });

  test('[MARK1-BUS-U13] the events that come during a reading make one reading more, only after it', async () => {
    const chats = listed(chatOf('a', SHOP));
    const fleet = forja({
      'chats:list': [chats, chats],
      'chats:statuses': [statuses({ a: 'question' }), statuses({ a: 'approval' })],
      'projects:list': [opened([{ path: SHOP }]), opened([{ path: SHOP }])],
      'sandboxes:list': [NONE, NONE],
    });
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    pushed(service, 'chats:changed');
    pushed(service, 'sandboxes:changed');
    pushed(service, 'chats:changed');
    expect(fleet.calls).toStrictEqual(READING);
    await settle();
    expect(fleet.calls).toStrictEqual([...READING, ...READING]);
    expect(known(service)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'approval', contexts: [{ key: SHOP, status: 'approval' }] },
        ],
      }),
    );
  });

  test('[MARK1-BUS-U14] an event that does not change the marks reads nothing', async () => {
    const fleet = forja({});
    const service = new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000]));
    pushed(service, 'chats:recorded');
    pushed(service, 'tests:changed');
    pushed(service, 'machine:changed');
    await settle();
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[MARK1-BUS-U15] a reading that changes nothing does not tell the windows, nor one with no mark at all', async () => {
    const chats = listed(chatOf('a', SHOP), chatOf('b', SHOP));
    const fleet = forja({
      'chats:list': [listed(), chats, chats],
      'chats:statuses': [
        statuses({}),
        statuses({ a: 'unread', b: 'read' }),
        statuses({ a: 'unread', b: 'working' }),
      ],
      'projects:list': [
        opened([{ path: SHOP }]),
        opened([{ path: SHOP }]),
        opened([{ path: SHOP }]),
      ],
      'sandboxes:list': [NONE, NONE, NONE],
    });
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, new EndlessMock([5_000]));
    pushed(service, 'chats:changed');
    await settle();
    expect(ipc.sent).toStrictEqual([]);
    pushed(service, 'chats:changed');
    await settle();
    pushed(service, 'chats:changed');
    await settle();
    expect(ipc.sent).toStrictEqual([MARKED]);
  });

  test('[MARK1-BUS-U16] reading the marks reads every connected machine never read, answers what is known without waiting, and only the connected ones', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR, { ...FAR, id: 'nuvem', state: 'offline' }]),
      replies: {
        'local chats:list': [listed(chatOf('a'))],
        'local chats:statuses': [statuses({ a: 'unread' })],
        'local projects:list': [opened([])],
        'local sandboxes:list': [NONE],
      },
    });
    const ipc = new RecordedMock();
    const service = new MarksService(fleet, ipc, new EndlessMock([5_000]));
    expect(service.execute({ kind: 'read' })).toStrictEqual(ok({ machines: [] }));
    await settle();
    expect(service.execute({ kind: 'read' })).toStrictEqual(
      ok({
        machines: [
          { machine: 'local', status: 'unread', contexts: [{ key: '', status: 'unread' }] },
        ],
      }),
    );
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'chats:list', {}],
      ['call', 'local', 'chats:statuses', {}],
      ['call', 'local', 'projects:list', {}],
      ['call', 'local', 'sandboxes:list', {}],
      ...READING,
    ]);
    expect(ipc.sent).toStrictEqual([MARKED]);
  });

  test('[MARK1-BUS-U17] with the list of machines unreadable, reading the marks and a change of the fleet fail with the reason', () => {
    const states = fail({ code: 'io-failed', message: 'Sem frota.' });
    const service = new MarksService(
      new Fleet({ states }),
      new RecordedMock(),
      new EndlessMock([5_000]),
    );
    expect(service.execute({ kind: 'read' })).toStrictEqual(states);
    expect(service.execute({ kind: 'fleet' })).toStrictEqual(states);
  });

  test('[MARK1-BUS-U18] what is found is owned even when another part is unknown: a folder of the verbo.yaml of a root with the folders of another root failing, and a sandbox of a root with a project that did not describe itself', async () => {
    const lost = new MarksService(
      forja({
        'chats:list': [listed(chatOf('f', API), chatOf('o', '/srv/outro'))],
        'chats:statuses': [statuses({ f: 'question', o: 'approval' })],
        'projects:list': [opened([{ path: SHOP }, { path: BLOG }])],
        'sandboxes:list': [NONE],
        'projects:folders': [folders(API), BROKEN],
      }),
      new RecordedMock(),
      new EndlessMock([5_000]),
    );
    const invalid = new MarksService(
      forja({
        'chats:list': [listed(chatOf('x', '/sb/login'), chatOf('p', '/sb/post'))],
        'chats:statuses': [statuses({ x: 'unread', p: 'approval' })],
        'projects:list': [
          opened([{ path: SHOP }], [{ scope: 'project', path: BLOG, message: 'não abre' }]),
        ],
        'sandboxes:list': [sandboxes(sandboxOf(SHOP, '/sb/login'), sandboxOf(BLOG, '/sb/post'))],
        'projects:folders': [folders()],
      }),
      new RecordedMock(),
      new EndlessMock([5_000]),
    );
    pushed(lost, 'chats:changed');
    pushed(invalid, 'chats:changed');
    await settle();
    expect(known(lost)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'question', contexts: [{ key: SHOP, status: 'question' }] },
        ],
      }),
    );
    expect(known(invalid)).toStrictEqual(
      ok({
        machines: [
          { machine: 'forja', status: 'unread', contexts: [{ key: SHOP, status: 'unread' }] },
        ],
      }),
    );
  });
});
