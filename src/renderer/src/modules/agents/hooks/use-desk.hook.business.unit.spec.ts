import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useContexts } from '../../projects/hooks/use-contexts.hook';
import { useOpened } from '../../projects/hooks/use-opened.hook';
import { useSandboxes } from '../../projects/hooks/use-sandboxes.hook';
import { useDesk, type Desk } from './use-desk.hook';
import { useFocusMode } from './use-focus-mode.hook';

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };

const RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;

/** Um chat da Pessoal e um da loja. */
const CHATS: readonly Chat[] = [
  { id: 'pessoal', title: 'Pessoal', runtime: RUNTIME, createdAt: '2026-12-01T09:00:00.000Z' },
  {
    id: 'loja',
    title: 'Loja',
    runtime: RUNTIME,
    createdAt: '2026-12-01T09:00:00.000Z',
    project: shop.path,
  },
];

/** Nunca responde: a lista fica carregando. */
const pending = new Promise(() => {});

/** A ponte de verdade, com o servidor respondendo por canal, e o aparelho sem nada guardado. */
function mainAnswering(answers: Record<string, unknown>): void {
  localStorage.clear();
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(
      {
        'projects:list': ok({ projects: [shop], invalid: [] }),
        'sandboxes:list': ok({ sandboxes: [] }),
        'projects:folders': ok({ folders: [], primary: null }),
        ...answers,
      }[channel],
    ),
  );
}

/** Guarda neste aparelho a disposição dada. */
function keep(saved: string): void {
  localStorage.setItem('verbo-ade.desks', saved);
}

/** As mesas no contexto dado, com os projetos e os sandboxes de verdade e os chats dados. */
function desk(key: string, { chats }: { readonly chats?: readonly Chat[] } = { chats: CHATS }) {
  return renderHook(
    ({ current }: { readonly current: string }) => {
      const opened = useOpened();
      const sandboxes = useSandboxes();
      const contexts = useContexts({ opened, sandboxes });
      return { contexts, desk: useDesk(current, { contexts, chats, sandboxes }) };
    },
    { initialProps: { current: key } },
  );
}

/** As janelas do contexto atual: o que cada aba mostra, por janela, por coluna. */
function shownOf({ tiles }: Desk): string[][][] {
  return tiles.columns.map((column) =>
    column.map((tile) => tile.tabs.map((tab) => Object.values(tab.context).join(':'))),
  );
}

/** O que está guardado neste aparelho. */
function stored(): unknown {
  return JSON.parse(localStorage.getItem('verbo-ade.desks') ?? 'null');
}

/** A mesa salva da loja: um chat dela e um sandbox, em duas colunas, de larguras diferentes. */
const LOJA = {
  columns: [['w0'], ['w1']],
  frames: { w0: { tabs: ['t0'], active: 't0' }, w1: { tabs: ['t1'], active: 't1' } },
  contexts: {
    t0: { kind: 'chat', slug: 'loja', project: shop.path },
    t1: { kind: 'sandbox', slug: 'login' },
  },
  next: 2,
  widths: [0.7, 0.3],
};

const SAVED = JSON.stringify({ version: 1, desks: { [shop.path]: LOJA } });

/** Uma mesa salva da loja com duas colunas de larguras diferentes, nada maximizado nem em foco. */
const PAIR = {
  columns: [['w0'], ['w1']],
  frames: { w0: { tabs: ['t0'], active: 't0' }, w1: { tabs: ['t1'], active: 't1' } },
  contexts: {
    t0: { kind: 'chat', slug: 'loja', project: shop.path },
    t1: { kind: 'gallery', project: shop.path },
  },
  next: 2,
  widths: [0.7, 0.3],
};

describe('useDesk', () => {
  test('[USEDES-BUS-U01] starts on the welcome and keeps the windows opened', () => {
    mainAnswering({});
    const { result } = desk('');
    expect(
      result.current.desk.tiles.columns.map((column) =>
        column.map(({ id, context, active }) => ({ id, context, active })),
      ),
    ).toStrictEqual([[{ id: 'w0', context: { kind: 'welcome' }, active: 't0' }]]);
    act(() => result.current.desk.tiles.open({ kind: 'browser' }));
    expect(result.current.desk.tiles.columns.flat().map((tile) => tile.context.kind)).toStrictEqual(
      ['browser'],
    );
    expect(Object.keys(result.current.desk)).toStrictEqual([
      'key',
      'tiles',
      'focused',
      'parked',
      'browser',
      'browsing',
      'chatOwner',
      'drive',
    ]);
  });

  test('[USEDES-BUS-U02] each change is saved on this device, without the creations of an agent or a room nor the size of the stage', async () => {
    mainAnswering({});
    const { result } = desk(shop.path);
    await waitFor(() => expect(result.current.contexts.loading).toBe(false));
    act(() => result.current.desk.tiles.open({ kind: 'gallery', project: shop.path }));
    act(() => result.current.desk.tiles.open({ kind: 'new-agent', project: shop.path }));
    act(() => result.current.desk.tiles.measure(2000, 900));
    expect(shownOf(result.current.desk)).toStrictEqual([
      [['gallery:/home/ana/loja']],
      [['new-agent:/home/ana/loja']],
    ]);
    expect(stored()).toStrictEqual({
      version: 1,
      desks: {
        [shop.path]: {
          columns: [['w0']],
          frames: { w0: { tabs: ['t0'], active: 't0' } },
          contexts: { t0: { kind: 'gallery', project: shop.path } },
          next: 2,
        },
      },
    });
  });

  test('[USEDES-BUS-U03] on birth, restores what was saved on this device, and then closes what is known to be gone', async () => {
    mainAnswering({});
    keep(SAVED);
    const { result } = desk(shop.path, {});
    expect(shownOf(result.current.desk)).toStrictEqual([
      [['chat:loja:/home/ana/loja']],
      [['sandbox:login']],
    ]);
    expect(result.current.desk.tiles.widths).toStrictEqual([0.7, 0.3]);
    await waitFor(() =>
      expect(shownOf(result.current.desk)).toStrictEqual([[['chat:loja:/home/ana/loja']]]),
    );
  });

  test('[USEDES-BUS-U04] a broken save, an unknown version or a desk that does not fit start on the welcome; a field of a newer version is ignored', () => {
    mainAnswering({ 'sandboxes:list': pending });
    keep('{ quebrado');
    expect(shownOf(desk(shop.path).result.current.desk)).toStrictEqual([[['welcome']]]);
    keep(JSON.stringify({ version: 0, desks: { [shop.path]: LOJA } }));
    expect(shownOf(desk(shop.path).result.current.desk)).toStrictEqual([[['welcome']]]);
    keep(JSON.stringify({ version: 1, desks: { [shop.path]: { ...LOJA, next: 1 } } }));
    expect(shownOf(desk(shop.path).result.current.desk)).toStrictEqual([[['welcome']]]);
    keep(JSON.stringify({ version: 1, desks: { [shop.path]: { ...LOJA, color: 'x' } } }));
    expect(shownOf(desk(shop.path, {}).result.current.desk)).toStrictEqual([
      [['chat:loja:/home/ana/loja']],
      [['sandbox:login']],
    ]);
  });

  test('[USEDES-BUS-U05] with projects, chats, sandboxes or folders failing or not read yet, the saved layout stays the same', async () => {
    const both = JSON.stringify({
      version: 1,
      desks: { [shop.path]: LOJA, '/home/ana/fechado': LOJA },
    });
    mainAnswering({
      'projects:list': fail({ code: 'io-failed', message: 'sem disco' }),
      'sandboxes:list': pending,
    });
    keep(both);
    const failing = desk(shop.path, {});
    await act(() => Promise.resolve());
    expect(stored()).toStrictEqual(JSON.parse(both));
    failing.unmount();
    mainAnswering({
      'sandboxes:list': fail({ code: 'io-failed', message: 'sem docker' }),
      'projects:folders': pending,
    });
    keep(SAVED);
    const loading = desk(shop.path, {});
    await waitFor(() => expect(loading.result.current.contexts.loading).toBe(false));
    expect(stored()).toStrictEqual(JSON.parse(SAVED));
    expect(shownOf(loading.result.current.desk)).toStrictEqual([
      [['chat:loja:/home/ana/loja']],
      [['sandbox:login']],
    ]);
  });

  test('[USEDES-BUS-U06] each context has its desk: switching shows its own, keeps the other mounted and opens nothing of another context', async () => {
    mainAnswering({});
    const { result, rerender } = desk('');
    await waitFor(() => expect(result.current.contexts.loading).toBe(false));
    act(() => result.current.desk.tiles.open({ kind: 'chat', slug: 'pessoal' }));
    act(() => result.current.desk.tiles.open({ kind: 'new-room' }));
    act(() => result.current.desk.tiles.open({ kind: 'chat', slug: 'loja', project: shop.path }));
    expect(shownOf(result.current.desk)).toStrictEqual([[['chat:pessoal']], [['new-room']]]);
    rerender({ current: shop.path });
    expect(shownOf(result.current.desk)).toStrictEqual([[['welcome']]]);
    act(() => result.current.desk.tiles.open({ kind: 'chat', slug: 'loja', project: shop.path }));
    expect(shownOf(result.current.desk)).toStrictEqual([[['chat:loja:/home/ana/loja']]]);
    expect(result.current.desk.parked.map((parked) => parked.key)).toStrictEqual(['', shop.path]);
    rerender({ current: '' });
    expect(shownOf(result.current.desk)).toStrictEqual([[['chat:pessoal']]]);
  });

  test('[USEDES-BUS-U07] a chat is of the context of its folder; a deleted one is of none, and none is known while the library has not come', async () => {
    mainAnswering({});
    const { result } = desk('');
    await waitFor(() => expect(result.current.desk.chatOwner('loja')).toBe(shop.path));
    expect(result.current.desk.chatOwner('pessoal')).toBe('');
    expect(result.current.desk.chatOwner('apagado')).toBe(null);
    expect(desk('', {}).result.current.desk.chatOwner('loja')).toBe(undefined);
  });

  test('[USEDES-BUS-U08] a test run and a chat of a sandbox (worktree) of the current context open in it; from another context, nothing opens', async () => {
    const worktree = '/home/ana/.verbo-ade/sandboxes/login';
    mainAnswering({
      'sandboxes:list': ok({
        sandboxes: [
          {
            id: 'login',
            kind: 'sandbox',
            project: shop.path,
            name: 'Login',
            path: worktree,
            from: 'main',
            branch: 'sandbox/login',
            ports: {},
            status: 'stopped',
            url: null,
            error: null,
          },
        ],
      }),
    });
    const rota: Chat = {
      id: 'rota',
      title: 'Rotas',
      runtime: RUNTIME,
      createdAt: '2026-12-01T09:00:00.000Z',
      project: worktree,
    };
    const { result, rerender } = desk('', { chats: [...CHATS, rota] });
    await waitFor(() => expect(result.current.contexts.ownerOf(worktree)).toBe(shop.path));
    act(() => result.current.desk.tiles.open({ kind: 'test-run', slug: 'r1', project: worktree }));
    expect(shownOf(result.current.desk)).toStrictEqual([[['welcome']]]);
    rerender({ current: shop.path });
    act(() => result.current.desk.tiles.open({ kind: 'test-run', slug: 'r1', project: worktree }));
    act(() => result.current.desk.tiles.open({ kind: 'chat', slug: 'rota', project: worktree }));
    expect(shownOf(result.current.desk)).toStrictEqual([
      [['test-run:r1:/home/ana/.verbo-ade/sandboxes/login']],
      [['chat:rota:/home/ana/.verbo-ade/sandboxes/login']],
    ]);
  });

  test('[USEDES-BUS-U09] each saved desk is read on its own: one that does not read starts on the welcome, and the others come back', () => {
    mainAnswering({ 'sandboxes:list': pending });
    keep(
      JSON.stringify({
        version: 1,
        desks: {
          [shop.path]: LOJA,
          '': { ...LOJA, contexts: { ...LOJA.contexts, t1: { kind: 'futuro' } } },
        },
      }),
    );
    const { result, rerender } = desk(shop.path, {});
    expect(shownOf(result.current.desk)).toStrictEqual([
      [['chat:loja:/home/ana/loja']],
      [['sandbox:login']],
    ]);
    expect(stored()).toStrictEqual({ version: 1, desks: { [shop.path]: LOJA } });
    rerender({ current: '' });
    expect(shownOf(result.current.desk)).toStrictEqual([[['welcome']]]);
  });

  test('[USEDES-BUS-U10] the desk of a project that did not describe this time stays, with its tabs of unknown owner', async () => {
    mainAnswering({
      'projects:list': ok({
        projects: [],
        invalid: [{ scope: 'project', path: shop.path, message: 'Não é um repositório.' }],
      }),
    });
    keep(SAVED);
    const { result } = desk(shop.path);
    await waitFor(() =>
      expect(shownOf(result.current.desk)).toStrictEqual([[['chat:loja:/home/ana/loja']]]),
    );
    expect(result.current.contexts.failing).toStrictEqual([shop.path]);
  });

  test('[USEDES-BUS-U11] in focus mode (kept on this device) opening adds no column and the save gains no field; turning it off gives the layout back as it was', async () => {
    mainAnswering({});
    localStorage.setItem('verbo-ade.focus-mode', 'on');
    keep(JSON.stringify({ version: 1, desks: { [shop.path]: PAIR } }));
    const { result } = desk(shop.path);
    const mode = renderHook(() => useFocusMode());
    await waitFor(() => expect(result.current.contexts.loading).toBe(false));
    expect(result.current.desk.focused).toBe(true);
    expect(result.current.desk.tiles.alone).toBe('w1');
    act(() => result.current.desk.tiles.measure(3000, 900));
    act(() => result.current.desk.tiles.open({ kind: 'agent', slug: 'vega', project: shop.path }));
    expect(shownOf(result.current.desk)).toStrictEqual([
      [['chat:loja:/home/ana/loja']],
      [['gallery:/home/ana/loja', 'agent:vega:/home/ana/loja']],
    ]);
    expect(stored()).toStrictEqual({
      version: 1,
      desks: {
        [shop.path]: {
          ...PAIR,
          frames: { ...PAIR.frames, w1: { tabs: ['t1', 't2'], active: 't2' } },
          contexts: {
            ...PAIR.contexts,
            t2: { kind: 'agent', slug: 'vega', project: shop.path },
          },
          next: 3,
          focused: 'w1',
        },
      },
    });
    act(() => mode.result.current.choose(false));
    expect(result.current.desk.focused).toBe(false);
    expect(result.current.desk.tiles.alone).toBe(undefined);
    expect(result.current.desk.tiles.widths).toStrictEqual([0.7, 0.3]);
    expect(result.current.desk.tiles.columns).toHaveLength(2);
  });

  test('[USEDES-BUS-U12] each machine keeps its own desks on this device: a remote one in a key with its id, never touching the ones of the local machine', async () => {
    mainAnswering({});
    keep(SAVED);
    const remote = renderHook(() => {
      const opened = useOpened();
      const sandboxes = useSandboxes();
      const contexts = useContexts({ opened, sandboxes });
      return { contexts, desk: useDesk('', { contexts, chats: CHATS, sandboxes }, 'fazenda') };
    });
    expect(shownOf(remote.result.current.desk)).toStrictEqual([[['welcome']]]);
    act(() => remote.result.current.desk.tiles.open({ kind: 'browser' }));
    const kept = JSON.parse(localStorage.getItem('verbo-ade.desks:fazenda') ?? 'null');
    expect(Object.keys(kept.desks)).toStrictEqual(['']);
    expect(kept.desks[''].contexts).toStrictEqual({ t0: { kind: 'browser' } });
    expect(localStorage.getItem('verbo-ade.desks')).toBe(SAVED);
    remote.unmount();
    const again = renderHook(() => {
      const opened = useOpened();
      const sandboxes = useSandboxes();
      const contexts = useContexts({ opened, sandboxes });
      return { contexts, desk: useDesk('', { contexts, chats: CHATS, sandboxes }, 'fazenda') };
    });
    expect(shownOf(again.result.current.desk)).toStrictEqual([[['browser']]]);
    await waitFor(() => expect(again.result.current.contexts.loading).toBe(false));
    expect(localStorage.getItem('verbo-ade.desks')).toBe(SAVED);
  });
});
