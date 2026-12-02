import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useDockOpen } from './use-dock-open.hook';

describe('useDockOpen', () => {
  test('[USEDOC-BUS-U01] starts open, folds in every window at once and remembers it', () => {
    localStorage.clear();
    const one = renderHook(() => useDockOpen());
    const other = renderHook(() => useDockOpen());
    expect([one.result.current.open, other.result.current.open]).toStrictEqual([true, true]);
    act(() => one.result.current.toggle());
    expect([one.result.current.open, other.result.current.open]).toStrictEqual([false, false]);
    expect(localStorage.getItem('verbo-ade.dock')).toBe('closed');
    act(() => other.result.current.toggle());
    expect(renderHook(() => useDockOpen()).result.current.open).toBe(true);
  });
});
