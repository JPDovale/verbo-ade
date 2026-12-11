import { act, renderHook } from '@testing-library/react';
import { useReducer } from 'react';
import { describe, expect, test } from 'vitest';
import { tilesReducer, type TilesAction, type TilesState } from '../reducers/tiles.reducer';
import { useTiles } from './use-tiles.hook';

/** Uma mesa só, nas boas-vindas. */
const START: TilesState = {
  columns: [['w0']],
  frames: { w0: { tabs: ['t0'], active: 't0' } },
  contexts: { t0: { kind: 'welcome' } },
  next: 1,
};

/** Duas janelas lado a lado, a da direita em foco. */
const PAIR: TilesState = {
  columns: [['w0'], ['w1']],
  frames: { w0: { tabs: ['t0'], active: 't0' }, w1: { tabs: ['t1'], active: 't1' } },
  contexts: { t0: { kind: 'chat', slug: 'um' }, t1: { kind: 'chat', slug: 'dois' } },
  next: 2,
  focused: 'w1',
};

/** A vista de uma mesa guardada aqui, que muda pelo layout. */
function useView() {
  const [state, dispatch] = useReducer(tilesReducer, START);
  return useTiles(state, dispatch);
}

/** As janelas como colunas; cada janela, as abas como `id:o que mostra` e, depois do `@`, a da vez. */
function layoutOf(columns: ReturnType<typeof useTiles>['columns']) {
  return columns.map((column) =>
    column.map((tile) =>
      [
        ...tile.tabs.map((tab) => [tab.id, ...Object.values(tab.context)].join(':')),
        `@${tile.active}`,
      ].join(' '),
    ),
  );
}

/** Um palco onde cabem `count` janelas (de 520 pixels, com as divisas de 8), e não mais. */
function roomFor(count: number): number {
  return 520 * count + 8 * (count - 1);
}

describe('useTiles', () => {
  test('[USETIL-BUS-U01] starts with one window, on the welcome', () => {
    const { result } = renderHook(() => useView());
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:welcome @t0']]);
  });

  test('[USETIL-BUS-U02] show swaps what a tab shows, in place', () => {
    const { result } = renderHook(() => useView());
    act(() => result.current.show('t0', { kind: 'new-agent' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:new-agent @t0']]);
  });

  test('[USETIL-BUS-U03] opening takes the welcome, and then never takes the place of what is open', () => {
    const { result } = renderHook(() => useView());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'room', slug: 'review' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega @t0'],
      ['t1:room:review @t1'],
    ]);
    expect(result.current.tabs).toHaveLength(2);
  });

  test('[USETIL-BUS-U07] a maximized window takes the place of all, the others stay open; again, or closing it, brings them back', () => {
    const { result } = renderHook(() => useView());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-agent' }));
    act(() => result.current.toggleMaximize('w1'));
    expect(result.current.maximized).toBe('w1');
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega @t0'],
      ['t1:new-agent @t1'],
    ]);
    act(() => result.current.toggleMaximize('w1'));
    expect(result.current.maximized).toBe(undefined);
    act(() => result.current.toggleMaximize('w0'));
    act(() => result.current.close('t0'));
    expect(result.current.maximized).toBe(undefined);
  });

  test('[USETIL-BUS-U16] a tab dragged to a side becomes a window; to the centre of another, a tab of it', () => {
    const { result } = renderHook(() => useView());
    act(() => result.current.measure(roomFor(1)));
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    act(() => result.current.open({ kind: 'chat', slug: 'tres' }));
    expect(result.current.accepts({ kind: 'tab', id: 't2' }, 'w0', 'center')).toBe(false);
    expect(result.current.accepts({ kind: 'tab', id: 't2' }, 'w0', 'right')).toBe(true);
    act(() => result.current.moveTab('t2', 'w0', 'right'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um t1:chat:dois @t1'],
      ['t2:chat:tres @t2'],
    ]);
    act(() => result.current.moveTab('t0', 'w3', 'center'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t1:chat:dois @t1'],
      ['t2:chat:tres t0:chat:um @t0'],
    ]);
    expect(result.current.accepts({ kind: 'tab', id: 't1' }, 'w0', 'left')).toBe(false);
    act(() => result.current.moveTab('t1', 'w3', 'center'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t2:chat:tres t0:chat:um t1:chat:dois @t1'],
    ]);
  });

  test('[USETIL-BUS-U17] a window dropped on the centre of another joins its tabs, keeping its own in view', () => {
    const { result } = renderHook(() => useView());
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    expect(result.current.accepts({ kind: 'window', id: 'w1' }, 'w1', 'center')).toBe(false);
    act(() => result.current.move('w1', 'w0', 'center'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:chat:um t1:chat:dois @t1']]);
  });

  test('[USETIL-BUS-U20] the widths of the columns and the heights of the windows are fractions that add up to one', () => {
    const { result } = renderHook(() => useView());
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    expect(result.current.widths).toStrictEqual([0.5, 0.5]);
    act(() => result.current.resizeColumn(0, 0.5));
    expect(result.current.widths).toStrictEqual([0.8, 0.2]);
    expect(result.current.heightOf('w0')).toBe(1);
  });

  test('[USETIL-BUS-U21] in focus mode, the window alone is the maximized one, else the one in use, else the last', () => {
    const view = (state: TilesState) => renderHook(() => useTiles(state, () => {}, true));
    expect(view(PAIR).result.current.alone).toBe('w1');
    expect(view({ ...PAIR, focused: 'w0' }).result.current.alone).toBe('w0');
    expect(view({ ...PAIR, focused: 'w0', maximized: 'w1' }).result.current.alone).toBe('w1');
    expect(view({ ...PAIR, focused: 'sumiu' }).result.current.alone).toBe('w1');
    expect(view(PAIR).result.current.single).toBe(true);
  });

  test('[USETIL-BUS-U22] out of focus mode, the window alone is only the maximized one', () => {
    const view = (state: TilesState) => renderHook(() => useTiles(state, () => {}));
    expect(view({ ...PAIR, focused: 'w0' }).result.current.alone).toBe(undefined);
    expect(view({ ...PAIR, maximized: 'w0' }).result.current.alone).toBe('w0');
    expect(view(PAIR).result.current.single).toBe(false);
  });

  test('[USETIL-BUS-U23] opening carries the focus mode; opening behind goes behind only in focus mode', () => {
    const actions: TilesAction[] = [];
    const record = (action: TilesAction) => actions.push(action);
    const focused = renderHook(() => useTiles(START, record, true)).result.current;
    focused.open({ kind: 'browser' });
    focused.openBehind({ kind: 'browser' });
    const split = renderHook(() => useTiles(START, record)).result.current;
    split.open({ kind: 'browser' });
    split.openBehind({ kind: 'browser' });
    expect(actions).toStrictEqual([
      { type: 'open', context: { kind: 'browser' }, single: true },
      { type: 'open', context: { kind: 'browser' }, single: true, behind: true },
      { type: 'open', context: { kind: 'browser' }, single: false },
      { type: 'open', context: { kind: 'browser' }, single: false },
    ]);
  });
});
