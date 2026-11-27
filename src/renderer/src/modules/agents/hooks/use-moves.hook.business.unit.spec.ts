import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useMoves } from './use-moves.hook';

describe('useMoves', () => {
  test('[USEMOV-BUS-U01] dragging one window over another lights the side under the pointer', () => {
    const { result } = renderHook(() => useMoves(() => {}));
    act(() => result.current('a').onDragStart());
    act(() => result.current('b').onDragOver('top'));
    expect(result.current('b').drop).toBe('top');
    expect(result.current('a').drop).toBe(undefined);
    act(() => result.current('b').onDragLeave());
    expect(result.current('b').drop).toBe(undefined);
  });

  test('[USEMOV-BUS-U02] dropping moves the dragged window to that side, and ends the drag', () => {
    const moved: string[] = [];
    const { result } = renderHook(() =>
      useMoves((id, target, edge) => moved.push(`${id}>${target}:${edge}`)),
    );
    act(() => result.current('a').onDragStart());
    act(() => result.current('b').onDragOver('left'));
    act(() => result.current('b').onDrop('left'));
    expect(moved).toStrictEqual(['a>b:left']);
    expect(result.current('b').drop).toBe(undefined);
  });

  test('[USEMOV-BUS-U03] over itself, or with nothing dragged, nothing lights and nothing moves', () => {
    const moved: string[] = [];
    const { result } = renderHook(() => useMoves((id) => moved.push(id)));
    act(() => result.current('b').onDragOver('left'));
    act(() => result.current('b').onDrop('left'));
    act(() => result.current('a').onDragStart());
    act(() => result.current('a').onDragOver('right'));
    expect(result.current('a').drop).toBe(undefined);
    act(() => result.current('a').onDragEnd());
    expect(moved).toStrictEqual([]);
  });
});
