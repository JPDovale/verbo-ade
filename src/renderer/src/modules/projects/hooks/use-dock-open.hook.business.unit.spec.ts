import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useDockOpen } from './use-dock-open.hook';

describe('useDockOpen', () => {
  test('[USEDOC-BUS-U01] starts open, folds only the section of its own chat and remembers it', () => {
    localStorage.clear();
    const one = renderHook(() => useDockOpen('chat-a'));
    const same = renderHook(() => useDockOpen('chat-a'));
    const other = renderHook(() => useDockOpen('chat-b'));
    expect([one.result.current.open, other.result.current.open]).toStrictEqual([true, true]);
    act(() => one.result.current.toggle());
    expect([
      one.result.current.open,
      same.result.current.open,
      other.result.current.open,
    ]).toStrictEqual([false, false, true]);
    expect(localStorage.getItem('verbo-ade.dock:chat-a')).toBe('closed');
    expect(renderHook(() => useDockOpen('chat-a')).result.current.open).toBe(false);
    act(() => same.result.current.toggle());
    expect(renderHook(() => useDockOpen('chat-a')).result.current.open).toBe(true);
  });
});
