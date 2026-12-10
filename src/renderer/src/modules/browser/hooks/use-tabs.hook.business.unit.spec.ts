import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { BrowserState, BrowserTab } from '../../../../../shared/schemas/browser.schema';
import { useTabs, type Scope } from './use-tabs.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve({ 'browser:place': ok(EMPTY), ...answers }[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const EMPTY: BrowserState = { tabs: [], active: null, driven: 0 };
const OPEN: BrowserState = {
  tabs: [
    {
      id: 'b1',
      url: 'http://localhost:5173/',
      title: 'Loja',
      loading: false,
      back: false,
      forward: false,
      owner: null,
    },
  ],
  active: 'b1',
  driven: 0,
};

const SHOP = '/home/ana/loja';

/** Uma aba da pessoa (sem dono). */
function tabOf(id: string): BrowserTab {
  return {
    id,
    url: `http://localhost/${id}`,
    title: id,
    loading: false,
    back: false,
    forward: false,
    owner: null,
  };
}

/** Uma aba de um chat (o dono). */
function ownedTab(id: string, chat: string): BrowserTab {
  return { ...tabOf(id), owner: { chat, title: chat } };
}

/** Os chats e o contexto de cada um: a loja (um no sandbox dela), o blog, um apagado (nenhum). */
const CHATS: Readonly<Record<string, string | null>> = {
  loja: SHOP,
  worktree: SHOP,
  blog: '/home/ana/blog',
  apagado: null,
};

/** O contexto dado, com a memória dada; o que a janela pede à memória fica anotado. */
function scopeOf(
  key: string,
  asked: string[],
  memory: Partial<Pick<Scope, 'claimed' | 'last' | 'ownerOf'>> = {},
): Scope {
  return {
    key,
    ownerOf: (chat) => CHATS[chat],
    claimed: {},
    claim: (tabs) => asked.push(`claim:${tabs.join(',')}`),
    last: undefined,
    remember: (tab) => asked.push(`remember:${tab}`),
    ...memory,
  };
}

/** A biblioteca dos chats ainda não lida: nenhum dono se sabe. */
const UNREAD: Readonly<Record<string, string>> = {};

/** A Pessoal, sem memória, sem anotar nada. */
const PERSONAL = scopeOf('', []);

describe('useTabs', () => {
  test('[USETAB-BUS-U01] starts loading, then shows the tabs; one that does not come is the failed state', async () => {
    mainAnswering({ 'browser:state': ok(OPEN) });
    const ready = renderHook(() => useTabs(PERSONAL));
    expect(ready.result.current.view).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(ready.result.current.view).toStrictEqual({ status: 'ready', state: OPEN }),
    );
    ready.unmount();
    const broken = { code: 'no-window', message: 'Sem janela.' };
    mainAnswering({ 'browser:state': fail(broken) });
    const failed = renderHook(() => useTabs(PERSONAL));
    await waitFor(() =>
      expect(failed.result.current.view).toStrictEqual({ status: 'failed', error: broken }),
    );
    failed.unmount();
  });

  test('[USETAB-BUS-U02] reads the tabs again when the browser says it changed, keeping the same state while nothing changes', async () => {
    const answers: Record<string, unknown> = { 'browser:state': ok(EMPTY) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useTabs(PERSONAL));
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: EMPTY }),
    );
    const first = result.current.view;
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(result.current.view).toBe(first);
    answers['browser:state'] = ok(OPEN);
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: OPEN }),
    );
  });

  test('[USETAB-BUS-U03] what the person does goes to the browser, and the state that comes back is shown', async () => {
    const calls = mainAnswering({
      'browser:state': ok(EMPTY),
      'browser:open': ok(OPEN),
      'browser:select': ok(OPEN),
      'browser:close': ok(EMPTY),
      'browser:go': ok(OPEN),
      'browser:place': ok(OPEN),
    });
    const { result, unmount } = renderHook(() => useTabs(PERSONAL));
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: EMPTY }),
    );
    act(() => result.current.open('localhost:5173'));
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: OPEN }),
    );
    act(() => result.current.open());
    act(() => result.current.select('b1'));
    act(() => result.current.go('b1', 'reload'));
    act(() => result.current.place({ x: 1, y: 2, width: 3, height: 4 }));
    act(() => result.current.close('b1'));
    await waitFor(() => expect(calls.length).toBe(9));
    expect(calls.slice(1)).toStrictEqual([
      { channel: 'browser:open', input: { url: 'localhost:5173' } },
      { channel: 'browser:open', input: {} },
      { channel: 'browser:select', input: { tab: 'b1' } },
      { channel: 'browser:go', input: { tab: 'b1', to: 'reload' } },
      {
        channel: 'browser:place',
        input: { bounds: { x: 1, y: 2, width: 3, height: 4 }, tab: 'b1' },
      },
      { channel: 'browser:close', input: { tab: 'b1' } },
      {
        channel: 'browser:place',
        input: { bounds: { x: 1, y: 2, width: 3, height: 4 }, tab: null },
      },
      {
        channel: 'browser:place',
        input: { bounds: { x: 1, y: 2, width: 3, height: 4 }, tab: 'b1' },
      },
    ]);
    unmount();
  });

  test('[USETAB-BUS-U04] only the tabs of the context: those of its chats (one in a sandbox of it too) and those of the person first seen in it; a tab of a deleted chat or of a closed project is in the personal one', async () => {
    const state: BrowserState = {
      tabs: [
        ownedTab('b1', 'loja'),
        ownedTab('b2', 'blog'),
        ownedTab('b3', 'worktree'),
        ownedTab('b4', 'apagado'),
        tabOf('b5'),
        tabOf('b6'),
      ],
      active: 'b2',
      driven: 3,
    };
    mainAnswering({ 'browser:state': ok(state) });
    const asked: string[] = [];
    const { result } = renderHook(() =>
      useTabs(scopeOf(SHOP, asked, { claimed: { b5: '/home/ana/blog' } })),
    );
    await waitFor(() =>
      expect(result.current.tabs.map((tab) => tab.id)).toStrictEqual(['b1', 'b3', 'b6']),
    );
    expect(result.current.shown?.id).toBe('b6');
    expect(asked).toStrictEqual(['claim:b6', 'remember:b6']);
    const personal = renderHook(() =>
      useTabs(scopeOf('', [], { claimed: { b5: '/home/ana/blog', b6: SHOP } })),
    );
    await waitFor(() =>
      expect(personal.result.current.tabs.map((tab) => tab.id)).toStrictEqual(['b4']),
    );
  });

  test('[USETAB-BUS-U05] the tab on show: the active one if it is of the context, else the last it showed, else its last; none with no tab', async () => {
    const state: BrowserState = {
      tabs: [ownedTab('b1', 'loja'), ownedTab('b2', 'loja'), ownedTab('b3', 'blog')],
      active: 'b3',
      driven: 1,
    };
    mainAnswering({ 'browser:state': ok(state) });
    const remembered = renderHook(() => useTabs(scopeOf(SHOP, [], { last: 'b1' })));
    await waitFor(() => expect(remembered.result.current.shown?.id).toBe('b1'));
    remembered.unmount();
    const last = renderHook(() => useTabs(scopeOf(SHOP, [])));
    await waitFor(() => expect(last.result.current.shown?.id).toBe('b2'));
    last.unmount();
    const active = renderHook(() => useTabs(scopeOf('/home/ana/blog', [])));
    await waitFor(() => expect(active.result.current.shown?.id).toBe('b3'));
    active.unmount();
    const empty = renderHook(() => useTabs(scopeOf('/home/ana/outro', [])));
    await waitFor(() => expect(empty.result.current.view.status).toBe('ready'));
    expect(empty.result.current.shown).toBe(undefined);
    expect(empty.result.current.tabs).toStrictEqual([]);
  });

  test('[USETAB-BUS-U06] while the library loads or failed, a tab with an owner is in no context, and in its own once it comes', async () => {
    const state: BrowserState = { tabs: [ownedTab('b1', 'loja')], active: 'b1', driven: 1 };
    mainAnswering({ 'browser:state': ok(state) });
    const known: { ownerOf: Scope['ownerOf'] } = { ownerOf: (chat) => UNREAD[chat] };
    const { result, rerender } = renderHook(() =>
      useTabs(scopeOf(SHOP, [], { ownerOf: (chat) => known.ownerOf(chat) })),
    );
    await waitFor(() => expect(result.current.view.status).toBe('ready'));
    expect(result.current.tabs).toStrictEqual([]);
    known.ownerOf = (chat) => CHATS[chat];
    rerender();
    expect(result.current.tabs.map((tab) => tab.id)).toStrictEqual(['b1']);
  });

  test('[USETAB-BUS-U07] the area shows the tab on show in the context, again when it changes, and none when the window goes', async () => {
    const answers: Record<string, unknown> = {
      'browser:state': ok({
        tabs: [ownedTab('b1', 'loja'), ownedTab('b2', 'blog')],
        active: 'b2',
        driven: 1,
      }),
    };
    const calls = mainAnswering(answers);
    answers['browser:place'] = answers['browser:state'];
    answers['browser:select'] = ok({
      tabs: [ownedTab('b1', 'loja'), ownedTab('b2', 'blog'), ownedTab('b3', 'loja')],
      active: 'b3',
      driven: 2,
    });
    const area = { x: 1, y: 2, width: 3, height: 4 };
    const { result, unmount } = renderHook(() => useTabs(scopeOf(SHOP, [])));
    await waitFor(() => expect(result.current.shown?.id).toBe('b1'));
    act(() => result.current.place(area));
    answers['browser:place'] = answers['browser:select'];
    act(() => result.current.select('b3'));
    await waitFor(() => expect(result.current.shown?.id).toBe('b3'));
    unmount();
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'browser:place')).toHaveLength(3),
    );
    expect(calls.filter((call) => call.channel === 'browser:place')).toStrictEqual([
      { channel: 'browser:place', input: { bounds: area, tab: 'b1' } },
      { channel: 'browser:place', input: { bounds: area, tab: 'b3' } },
      { channel: 'browser:place', input: { bounds: null, tab: null } },
    ]);
  });
});
