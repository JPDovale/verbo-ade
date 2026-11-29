import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWidth } from './use-width.hook';

describe('useWidth', () => {
  test('[HWIDTH-BUS-U01] starts at 20 of 48, follows the divider within its limits and is remembered', () => {
    localStorage.clear();
    const first = renderHook(() => useWidth());
    expect(first.result.current.width).toBe(20);
    act(() => {
      first.result.current.drag(-0.125);
      first.result.current.drag(-0.125);
    });
    expect(first.result.current.width).toBe(32);
    act(() => first.result.current.drag(-1));
    expect(first.result.current.width).toBe(36);
    act(() => first.result.current.drag(1));
    first.unmount();
    expect(renderHook(() => useWidth()).result.current.width).toBe(10);
  });
});
