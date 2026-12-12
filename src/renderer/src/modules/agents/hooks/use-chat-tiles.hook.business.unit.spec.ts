import { act, renderHook } from '@testing-library/react';
import { useReducer } from 'react';
import { describe, expect, test } from 'vitest';
import { useChatTiles } from './use-chat-tiles.hook';
import { tilesReducer, type TilesState } from '../reducers/tiles.reducer';
import { useTiles } from './use-tiles.hook';

/** Uma janela só, nas boas-vindas. */
const WELCOME: TilesState = {
  columns: [['w0']],
  frames: { w0: { tabs: ['t0'], active: 't0' } },
  contexts: { t0: { kind: 'welcome' } },
  next: 1,
};

/** Duas janelas lado a lado, cada uma com um chat da loja, a da direita em foco. */
const PAIR: TilesState = {
  columns: [['w0'], ['w1']],
  frames: { w0: { tabs: ['t0'], active: 't0' }, w1: { tabs: ['t1'], active: 't1' } },
  contexts: {
    t0: { kind: 'chat', slug: 'um', project: '/loja' },
    t1: { kind: 'chat', slug: 'dois', project: '/loja' },
  },
  next: 2,
  focused: 'w1',
};

/** Uma mesa só, guardada aqui (nas boas-vindas, sem outra): a vista dela muda pelo layout. */
function useDeskTiles(start: TilesState, single: boolean) {
  const [state, dispatch] = useReducer(tilesReducer, start);
  return useTiles(state, dispatch, single);
}

/** As janelas de verdade e os chats entre elas (no modo foco, com `single`). */
function useBoth(start: TilesState = WELCOME, single = false) {
  const tiles = useDeskTiles(start, single);
  return { tiles, chats: useChatTiles(tiles) };
}

/** Se o chat da aba à mostra de cada janela conta como visto. */
function seenOf(result: { readonly current: ReturnType<typeof useBoth> }) {
  return result.current.tiles.columns.flat().map((tile) => {
    const tab = tile.tabs.find(({ id }) => id === tile.active);
    return tab && result.current.chats.tileOf(tab, tile.id)?.shown;
  });
}

/** A primeira janela e a aba à mostra nela, como uma janela de chat a recebe. */
function firstOf(result: { readonly current: ReturnType<typeof useBoth> }) {
  const tile = result.current.tiles.columns[0]?.[0];
  const tab = tile?.tabs.find(({ id }) => id === tile.active);
  return tile && tab && result.current.chats.tileOf(tab, tile.id);
}

/** As janelas como `id da janela:o que a aba à mostra mostra`. */
function shownOf(result: { readonly current: ReturnType<typeof useBoth> }) {
  return result.current.tiles.columns.map((column) =>
    column.map(({ id, context }) => ({ id, context })),
  );
}

describe('useChatTiles', () => {
  test('[AGCHTH-BUS-U01] a new chat opens in place of the welcome; another chat opens without closing it', () => {
    const { result } = renderHook(() => useBoth());
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([]);
    act(() => result.current.chats.open());
    expect(shownOf(result)).toStrictEqual([
      [{ id: 'w0', context: { kind: 'new-chat', project: undefined } }],
    ]);
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([undefined]);
    act(() => result.current.chats.open('ola'));
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([undefined, 'ola']);
  });

  test('[AGCHTH-BUS-U02] the window of a chat knows its chat, shows the chat that is born, closes and grows', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open());
    expect(firstOf(result)?.chat).toBe(undefined);
    act(() => firstOf(result)?.opened('nasceu'));
    expect(result.current.chats.openedIn([undefined])).toStrictEqual(['nasceu']);
    act(() => firstOf(result)?.toggleMaximize?.());
    expect(result.current.tiles.maximized).toBe('w0');
    act(() => firstOf(result)?.close());
    expect(shownOf(result)).toStrictEqual([[{ id: 'w1', context: { kind: 'welcome' } }]]);
  });

  test('[AGCHTH-BUS-U03] a window that is not a chat has no chat tile', () => {
    const { result } = renderHook(() => useBoth());
    expect(firstOf(result)).toBe(undefined);
  });

  test('[AGCHTH-BUS-U04] a chat is of the folder it was opened in: the window keeps it, also when the chat is born', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open(undefined, '/loja'));
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([]);
    expect(result.current.chats.openedIn(['/loja'])).toStrictEqual([undefined]);
    expect(firstOf(result)?.project).toBe('/loja');
    act(() => firstOf(result)?.opened('nasceu'));
    expect(shownOf(result)).toStrictEqual([
      [{ id: 'w0', context: { kind: 'chat', slug: 'nasceu', project: '/loja' } }],
    ]);
  });

  test('[AGCHTH-BUS-U05] a chat shows the app browser in its own window, restoring a maximized one', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open('um'));
    act(() => firstOf(result)?.toggleMaximize?.());
    act(() => firstOf(result)?.browse?.());
    expect(result.current.tiles.maximized).toBe(undefined);
    expect(result.current.tiles.columns.flat().map((one) => one.context.kind)).toStrictEqual([
      'chat',
      'browser',
    ]);
  });

  test('[AGCHTH-BUS-U06] closing chats closes every tab that shows one of them, and leaves the rest', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open('um'));
    act(() => result.current.chats.open('dois'));
    act(() => result.current.tiles.open({ kind: 'browser' }));
    act(() => firstOf(result)?.closeChats(['um', 'dois']));
    expect(result.current.tiles.tabs.map((tab) => tab.context.kind)).toStrictEqual(['browser']);
  });

  test('[AGCHTH-BUS-U07] a chat opens another (its subagent) in a window beside it, splitting the screen even from a maximized one', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open('ola', '/loja'));
    act(() => firstOf(result)?.toggleMaximize?.());
    act(() => firstOf(result)?.openBeside?.('parte'));
    expect(result.current.tiles.maximized).toBe(undefined);
    expect(shownOf(result)).toStrictEqual([
      [{ id: 'w0', context: { kind: 'chat', slug: 'ola', project: '/loja' } }],
      [{ id: 'w1', context: { kind: 'chat', slug: 'parte', project: '/loja' } }],
    ]);
  });

  test('[AGCHTH-BUS-U08] in focus mode, only the chat of the window shown alone counts as shown, and no window maximizes', () => {
    const focused = renderHook(() => useBoth(PAIR, true)).result;
    expect(seenOf(focused)).toStrictEqual([false, true]);
    expect(firstOf(focused)?.toggleMaximize).toBe(undefined);
    const split = renderHook(() => useBoth(PAIR)).result;
    expect(seenOf(split)).toStrictEqual([true, true]);
  });

  test('[AGCHTH-BUS-U09] in focus mode, a subagent and the browser open as tabs in view of the window alone, keeping the maximized one', () => {
    const { result } = renderHook(() => useBoth({ ...PAIR, maximized: 'w0' }, true));
    act(() => firstOf(result)?.openBeside?.('parte'));
    expect(result.current.tiles.maximized).toBe('w0');
    expect(shownOf(result)).toStrictEqual([
      [{ id: 'w0', context: { kind: 'chat', slug: 'parte', project: '/loja' } }],
      [{ id: 'w1', context: { kind: 'chat', slug: 'dois', project: '/loja' } }],
    ]);
    act(() => firstOf(result)?.browse?.());
    expect(result.current.tiles.maximized).toBe('w0');
    expect(result.current.tiles.columns.flat().map((one) => one.context.kind)).toStrictEqual([
      'browser',
      'chat',
    ]);
    expect(result.current.tiles.tabs.map((tab) => tab.id)).toStrictEqual(['t0', 't2', 't3', 't1']);
  });
});
