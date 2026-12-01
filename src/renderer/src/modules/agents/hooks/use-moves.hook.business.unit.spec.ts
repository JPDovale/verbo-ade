import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useMoves } from './use-moves.hook';

describe('useMoves', () => {
  test('[USEMOV-BUS-U01] dragging one window over another lights the side under the pointer', () => {
    const { result } = renderHook(() => useMoves(() => {}));
    act(() => result.current.window('a').onDragStart());
    act(() => result.current.window('b').onDragOver('top'));
    expect(result.current.window('b').drop).toBe('top');
    expect(result.current.window('a').drop).toBe(undefined);
    act(() => result.current.window('b').onDragLeave());
    expect(result.current.window('b').drop).toBe(undefined);
  });

  test('[USEMOV-BUS-U02] dropping moves the dragged window to that side, and ends the drag', () => {
    const moved: string[] = [];
    const { result } = renderHook(() =>
      useMoves((source, target, edge) =>
        moved.push(`${source.kind}:${source.id}>${target}:${edge}`),
      ),
    );
    act(() => result.current.window('a').onDragStart());
    act(() => result.current.window('b').onDragOver('left'));
    act(() => result.current.window('b').onDrop('left'));
    expect(moved).toStrictEqual(['window:a>b:left']);
    expect(result.current.window('b').drop).toBe(undefined);
  });

  test('[USEMOV-BUS-U03] over itself, or with nothing dragged, nothing lights and nothing moves', () => {
    const moved: string[] = [];
    const { result } = renderHook(() => useMoves((source) => moved.push(source.id)));
    act(() => result.current.window('b').onDragOver('left'));
    act(() => result.current.window('b').onDrop('left'));
    act(() => result.current.window('a').onDragStart());
    act(() => result.current.window('a').onDragOver('right'));
    expect(result.current.window('a').drop).toBe(undefined);
    act(() => result.current.window('a').onDragEnd());
    expect(moved).toStrictEqual([]);
  });

  test('[USEMOV-BUS-U04] a dragged tab drops on the centre of a window, and only where it is accepted', () => {
    const moved: string[] = [];
    const { result } = renderHook(() =>
      useMoves(
        (source, target, edge) => moved.push(`${source.kind}:${source.id}>${target}:${edge}`),
        (_source, _target, edge) => edge === 'center',
      ),
    );
    act(() => result.current.tab('t1').onDragStart());
    act(() => result.current.window('w0').onDragOver('left'));
    expect(result.current.window('w0').drop).toBe(undefined);
    act(() => result.current.window('w0').onDragOver('center'));
    expect(result.current.window('w0').drop).toBe('center');
    act(() => result.current.window('w0').onDrop('center'));
    expect(moved).toStrictEqual(['tab:t1>w0:center']);
  });
});
