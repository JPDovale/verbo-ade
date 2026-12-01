import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { useToday } from './use-today.hook';

afterEach(() => {
  vi.useRealTimers();
});

describe('useToday', () => {
  test('[USETOD-BUS-U01] reads the moment and its weekday once, when the component mounts', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 12));
    const { result, rerender } = renderHook(() => useToday());
    vi.setSystemTime(new Date(2026, 11, 5, 12));
    rerender();
    expect(result.current).toStrictEqual({ at: new Date(2026, 11, 1, 12).getTime(), weekday: 2 });
  });
});
