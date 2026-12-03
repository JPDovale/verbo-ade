import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useTiles } from './use-tiles.hook';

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
    const { result } = renderHook(() => useTiles());
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:welcome @t0']]);
  });

  test('[USETIL-BUS-U02] show swaps what a tab shows, in place', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.show('t0', { kind: 'new-agent' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:new-agent @t0']]);
  });

  test('[USETIL-BUS-U03] opening takes the welcome, and then never takes the place of what is open', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'room', slug: 'review' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega @t0'],
      ['t1:room:review @t1'],
    ]);
    expect(result.current.tabs).toHaveLength(2);
  });

  test('[USETIL-BUS-U04] a creation opens beside what is open, and never twice', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-room' }));
    act(() => result.current.open({ kind: 'new-room' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega @t0'],
      ['t1:new-room @t1'],
    ]);
  });

  test('[USETIL-BUS-U05] closing a window leaves the others; closing the last brings the welcome back', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-agent' }));
    act(() => result.current.close('t0'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t1:new-agent @t1']]);
    act(() => result.current.close('t1'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t2:welcome @t2']]);
  });

  test('[USETIL-BUS-U06] a window moves to any side of another: left, right, above or below', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-agent' }));
    act(() => result.current.open({ kind: 'new-room' }));
    const ids = () => result.current.columns.map((column) => column.map((tile) => tile.id));
    act(() => result.current.move('w2', 'w0', 'top'));
    expect(ids()).toStrictEqual([['w2', 'w0'], ['w1']]);
    act(() => result.current.move('w1', 'w0', 'bottom'));
    expect(ids()).toStrictEqual([['w2', 'w0', 'w1']]);
    act(() => result.current.move('w0', 'w2', 'left'));
    act(() => result.current.move('w1', 'w2', 'right'));
    expect(ids()).toStrictEqual([['w0'], ['w2'], ['w1']]);
    act(() => result.current.move('w1', 'w1', 'left'));
    expect(ids()).toHaveLength(3);
  });

  test('[USETIL-BUS-U07] a maximized window takes the place of all, the others stay open; again, or closing it, brings them back', () => {
    const { result } = renderHook(() => useTiles());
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

  test('[USETIL-BUS-U08] creating a sandbox opens beside, once per project; past three columns, a sandbox opens as a tab', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/loja' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/loja' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/blog' }));
    act(() => result.current.open({ kind: 'sandbox', slug: 'login' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega @t0'],
      ['t1:new-sandbox:/home/ana/loja @t1'],
      ['t2:new-sandbox:/home/ana/blog t3:sandbox:login @t3'],
    ]);
  });

  test('[USETIL-BUS-U09] opening what is already open, in a hidden tab, brings that tab back and changes nothing else', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.measure(roomFor(1)));
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'tests', slug: '/home/ana/loja' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega t1:tests:/home/ana/loja @t1'],
    ]);
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:agent:vega t1:tests:/home/ana/loja @t0'],
    ]);
  });

  test('[USETIL-BUS-U10] the browser opens beside (or in the welcome); opening it again brings it back', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'browser' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:browser @t0']]);
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'browser' }));
    act(() => result.current.open({ kind: 'room', slug: 'revisao' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:browser @t0'],
      ['t1:agent:vega @t1'],
      ['t2:room:revisao @t2'],
    ]);
    act(() => result.current.close('t0'));
    act(() => result.current.open({ kind: 'browser' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t1:agent:vega @t1'],
      ['t2:room:revisao @t2'],
      ['t3:browser @t3'],
    ]);
  });

  test('[USETIL-BUS-U11] agents with the same name of different projects are different tabs; the draft moves to the project asked', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'new-agent', project: '/loja' }));
    act(() => result.current.open({ kind: 'agent', slug: 'vega', project: '/loja' }));
    act(() => result.current.open({ kind: 'new-agent', project: '/blog' }));
    expect(result.current.tabs.map((tab) => tab.context)).toStrictEqual([
      { kind: 'new-agent', project: '/blog' },
      { kind: 'agent', slug: 'vega', project: '/loja' },
    ]);
    act(() => result.current.open({ kind: 'agent', slug: 'vega', project: '/blog' }));
    expect(result.current.columns[2]?.[0]?.context).toStrictEqual({
      kind: 'agent',
      slug: 'vega',
      project: '/blog',
    });
  });

  test('[USETIL-BUS-U12] discarding closes every tab of what left', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'new-agent', project: '/loja' }));
    act(() => result.current.open({ kind: 'browser' }));
    act(() => result.current.discard((context) => context.kind !== 'browser'));
    expect(result.current.tabs.map((tab) => tab.context)).toStrictEqual([{ kind: 'browser' }]);
  });

  test('[USETIL-BUS-U13] on a wide stage a new thing splits into a window beside; when no other fits, it becomes a tab of the window in use', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.measure(roomFor(2)));
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    act(() => result.current.open({ kind: 'chat', slug: 'tres' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um @t0'],
      ['t1:chat:dois t2:chat:tres @t2'],
    ]);
    act(() => result.current.focus('w0'));
    act(() => result.current.open({ kind: 'chat', slug: 'quatro' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um t3:chat:quatro @t3'],
      ['t1:chat:dois t2:chat:tres @t2'],
    ]);
    act(() => result.current.measure(roomFor(3)));
    act(() => result.current.open({ kind: 'browser' }));
    expect(result.current.columns).toHaveLength(3);
  });

  test('[USETIL-BUS-U14] closing the tab in view shows its neighbour; selecting a tab shows it and puts its window in use', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.measure(roomFor(1)));
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    act(() => result.current.open({ kind: 'chat', slug: 'tres' }));
    act(() => result.current.select('t1'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um t1:chat:dois t2:chat:tres @t1'],
    ]);
    act(() => result.current.close('t1'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:chat:um t2:chat:tres @t2']]);
    act(() => result.current.close('t2'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:chat:um @t0']]);
  });

  test('[USETIL-BUS-U15] with a window maximized, a new thing becomes a tab of it instead of splitting', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    act(() => result.current.toggleMaximize('w0'));
    act(() => result.current.open({ kind: 'chat', slug: 'tres' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um t2:chat:tres @t2'],
      ['t1:chat:dois @t1'],
    ]);
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    expect(result.current.maximized).toBe(undefined);
  });

  test('[USETIL-BUS-U16] a tab dragged to a side becomes a window; to the centre of another, a tab of it', () => {
    const { result } = renderHook(() => useTiles());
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
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    expect(result.current.accepts({ kind: 'window', id: 'w1' }, 'w1', 'center')).toBe(false);
    act(() => result.current.move('w1', 'w0', 'center'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['t0:chat:um t1:chat:dois @t1']]);
  });

  test('[USETIL-BUS-U18] even on a huge stage it splits into three columns at most; then, if the height allows, one below another (two per column, the emptiest column first, the rightmost on a tie); then tabs', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.measure(roomFor(6), 1000));
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    act(() => result.current.open({ kind: 'chat', slug: 'tres' }));
    act(() => result.current.open({ kind: 'chat', slug: 'quatro' }));
    act(() => result.current.open({ kind: 'chat', slug: 'cinco' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um @t0'],
      ['t1:chat:dois @t1', 't4:chat:cinco @t4'],
      ['t2:chat:tres @t2', 't3:chat:quatro @t3'],
    ]);
    act(() => result.current.open({ kind: 'chat', slug: 'seis' }));
    act(() => result.current.open({ kind: 'chat', slug: 'sete' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um @t0', 't5:chat:seis t6:chat:sete @t6'],
      ['t1:chat:dois @t1', 't4:chat:cinco @t4'],
      ['t2:chat:tres @t2', 't3:chat:quatro @t3'],
    ]);
  });

  test('[USETIL-BUS-U19] a short stage does not split one window below another: it becomes a tab', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.measure(roomFor(6), 800));
    act(() => result.current.open({ kind: 'chat', slug: 'um' }));
    act(() => result.current.open({ kind: 'chat', slug: 'dois' }));
    act(() => result.current.open({ kind: 'chat', slug: 'tres' }));
    act(() => result.current.open({ kind: 'chat', slug: 'quatro' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['t0:chat:um @t0'],
      ['t1:chat:dois @t1'],
      ['t2:chat:tres t3:chat:quatro @t3'],
    ]);
  });
});
