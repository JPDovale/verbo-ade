import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useChatTiles } from './use-chat-tiles.hook';
import { useTiles } from './use-tiles.hook';

/** As janelas de verdade e os chats entre elas. */
function useBoth() {
  const tiles = useTiles();
  return { tiles, chats: useChatTiles(tiles) };
}

describe('useChatTiles', () => {
  test('[AGCHTH-BUS-U01] a new chat opens in place of the welcome; a chat opens in place of a window that is not creating', () => {
    const { result } = renderHook(() => useBoth());
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([]);
    act(() => result.current.chats.open());
    expect(result.current.tiles.columns).toStrictEqual([
      [{ id: 'w0', context: { kind: 'new-chat', project: undefined } }],
    ]);
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([undefined]);
    act(() => result.current.chats.open('ola'));
    expect(result.current.chats.openedIn([undefined])).toStrictEqual(['ola']);
  });

  test('[AGCHTH-BUS-U02] the window of a chat knows its chat, shows the chat that is born, closes and grows', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open());
    const tile = result.current.tiles.columns[0]?.[0];
    expect(tile && result.current.chats.tileOf(tile)?.chat).toBe(undefined);
    act(() => tile && result.current.chats.tileOf(tile)?.opened('nasceu'));
    expect(result.current.chats.openedIn([undefined])).toStrictEqual(['nasceu']);
    const born = result.current.tiles.columns[0]?.[0];
    act(() => born && result.current.chats.tileOf(born)?.toggleMaximize());
    expect(result.current.tiles.maximized).toBe('w0');
    act(() => born && result.current.chats.tileOf(born)?.close());
    expect(result.current.tiles.columns).toStrictEqual([
      [{ id: 'w1', context: { kind: 'welcome' } }],
    ]);
  });

  test('[AGCHTH-BUS-U03] a window that is not a chat has no chat tile', () => {
    const { result } = renderHook(() => useBoth());
    const welcome = result.current.tiles.columns[0]?.[0];
    expect(welcome && result.current.chats.tileOf(welcome)).toBe(undefined);
  });

  test('[AGCHTH-BUS-U04] a chat is of the folder it was opened in: the window keeps it, also when the chat is born', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open(undefined, '/loja'));
    expect(result.current.chats.openedIn([undefined])).toStrictEqual([]);
    expect(result.current.chats.openedIn(['/loja'])).toStrictEqual([undefined]);
    const tile = result.current.tiles.columns[0]?.[0];
    expect(tile && result.current.chats.tileOf(tile)?.project).toBe('/loja');
    act(() => tile && result.current.chats.tileOf(tile)?.opened('nasceu'));
    expect(result.current.tiles.columns).toStrictEqual([
      [{ id: 'w0', context: { kind: 'chat', slug: 'nasceu', project: '/loja' } }],
    ]);
  });

  test('[AGCHTH-BUS-U05] a chat shows the app browser in its own window, restoring a maximized one', () => {
    const { result } = renderHook(() => useBoth());
    act(() => result.current.chats.open('um'));
    const tile = result.current.tiles.columns[0]?.[0];
    act(() => tile && result.current.chats.tileOf(tile)?.toggleMaximize());
    const maximized = result.current.tiles.columns[0]?.[0];
    act(() => maximized && result.current.chats.tileOf(maximized)?.browse?.());
    expect(result.current.tiles.maximized).toBe(undefined);
    expect(result.current.tiles.columns.flat().map((one) => one.context.kind)).toStrictEqual([
      'chat',
      'browser',
    ]);
  });
});
