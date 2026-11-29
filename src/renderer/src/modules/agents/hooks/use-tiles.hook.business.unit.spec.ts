import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useTiles } from './use-tiles.hook';

/** As janelas como colunas de `id:o que mostra`. */
function layoutOf(columns: ReturnType<typeof useTiles>['columns']) {
  return columns.map((column) =>
    column.map((tile) => [tile.id, ...Object.values(tile.context)].join(':')),
  );
}

describe('useTiles', () => {
  test('[USETIL-BUS-U01] starts with one window, on the welcome', () => {
    const { result } = renderHook(() => useTiles());
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:welcome']]);
  });

  test('[USETIL-BUS-U02] show swaps what a window shows, in place', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.show('w0', { kind: 'new-agent' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:new-agent']]);
  });

  test('[USETIL-BUS-U03] opening from the bar takes the welcome; an item replaces the main window, unless it is creating', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'room', slug: 'review' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:room:review']]);
    act(() => result.current.show('w0', { kind: 'new-agent' }));
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:new-agent'], ['w1:agent:vega']]);
  });

  test('[USETIL-BUS-U04] a creation opens beside what is open, and never twice', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-room' }));
    act(() => result.current.open({ kind: 'new-room' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:agent:vega'], ['w1:new-room']]);
  });

  test('[USETIL-BUS-U05] closing a window leaves the others; closing the last brings the welcome back', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-agent' }));
    act(() => result.current.close('w0'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w1:new-agent']]);
    act(() => result.current.close('w1'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w2:welcome']]);
  });

  test('[USETIL-BUS-U06] a window moves to any side of another: left, right, above or below', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-agent' }));
    act(() => result.current.open({ kind: 'new-room' }));
    act(() => result.current.move('w2', 'w0', 'top'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['w2:new-room', 'w0:agent:vega'],
      ['w1:new-agent'],
    ]);
    act(() => result.current.move('w1', 'w0', 'bottom'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['w2:new-room', 'w0:agent:vega', 'w1:new-agent'],
    ]);
    act(() => result.current.move('w0', 'w2', 'left'));
    act(() => result.current.move('w1', 'w2', 'right'));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['w0:agent:vega'],
      ['w2:new-room'],
      ['w1:new-agent'],
    ]);
    act(() => result.current.move('w1', 'w1', 'left'));
    expect(layoutOf(result.current.columns)).toHaveLength(3);
  });

  test('[USETIL-BUS-U07] a maximized window takes the place of all; again, or closing it, brings the others back', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-agent' }));
    act(() => result.current.toggleMaximize('w1'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w1:new-agent']]);
    expect(result.current.maximized).toBe('w1');
    act(() => result.current.toggleMaximize('w1'));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:agent:vega'], ['w1:new-agent']]);
    act(() => result.current.toggleMaximize('w0'));
    act(() => result.current.close('w0'));
    expect(result.current.maximized).toBe(undefined);
  });

  test('[USETIL-BUS-U08] creating a sandbox opens beside, once per project; a sandbox replaces the main window', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/loja' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/loja' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/blog' }));
    act(() => result.current.open({ kind: 'sandbox', slug: 'login' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['w0:sandbox:login'],
      ['w1:new-sandbox:/home/ana/loja'],
      ['w2:new-sandbox:/home/ana/blog'],
    ]);
  });

  test('[USETIL-BUS-U09] the tests of a project replace the main window, and opening them again changes nothing', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'new-sandbox', slug: '/home/ana/loja' }));
    act(() => result.current.open({ kind: 'tests', slug: '/home/ana/loja' }));
    act(() => result.current.open({ kind: 'tests', slug: '/home/ana/loja' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([
      ['w0:tests:/home/ana/loja'],
      ['w1:new-sandbox:/home/ana/loja'],
    ]);
  });

  test('[USETIL-BUS-U10] the browser opens in a window of its own (or in the welcome), and nothing takes its place', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'browser' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:browser']]);
    act(() => result.current.open({ kind: 'agent', slug: 'vega' }));
    act(() => result.current.open({ kind: 'browser' }));
    act(() => result.current.open({ kind: 'room', slug: 'revisao' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w0:browser'], ['w1:room:revisao']]);
    act(() => result.current.close('w0'));
    act(() => result.current.open({ kind: 'browser' }));
    expect(layoutOf(result.current.columns)).toStrictEqual([['w1:room:revisao'], ['w2:browser']]);
  });

  test('[USETIL-BUS-U11] agents with the same name of different projects are different windows; the draft moves to the project asked', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'new-agent', project: '/loja' }));
    act(() => result.current.open({ kind: 'agent', slug: 'vega', project: '/loja' }));
    act(() => result.current.open({ kind: 'new-agent', project: '/blog' }));
    expect(result.current.columns.flat().map((tile) => tile.context)).toStrictEqual([
      { kind: 'new-agent', project: '/blog' },
      { kind: 'agent', slug: 'vega', project: '/loja' },
    ]);
    act(() => result.current.open({ kind: 'agent', slug: 'vega', project: '/blog' }));
    expect(result.current.columns[1]?.[0]?.context).toStrictEqual({
      kind: 'agent',
      slug: 'vega',
      project: '/blog',
    });
  });

  test('[USETIL-BUS-U12] discarding closes every window of what left', () => {
    const { result } = renderHook(() => useTiles());
    act(() => result.current.open({ kind: 'new-agent', project: '/loja' }));
    act(() => result.current.open({ kind: 'browser' }));
    act(() => result.current.discard((context) => context.kind !== 'browser'));
    expect(result.current.columns.flat().map((tile) => tile.context)).toStrictEqual([
      { kind: 'browser' },
    ]);
  });
});
