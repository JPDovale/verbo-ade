import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { useSample } from './use-sample.hook';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** A janela à mostra ou escondida. */
function shown(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
}

describe('useSample', () => {
  test('[USESAM-BUS-U01] samples on mount and at each interval while the window shows', () => {
    vi.useFakeTimers();
    shown('visible');
    const samples: string[] = [];
    renderHook(() => useSample(() => samples.push('s'), 1000));
    expect(samples).toStrictEqual(['s']);
    act(() => vi.advanceTimersByTime(2000));
    expect(samples).toStrictEqual(['s', 's', 's']);
  });

  test('[USESAM-BUS-U02] hidden, it does not sample; coming back or getting focus samples at once', () => {
    vi.useFakeTimers();
    shown('hidden');
    const samples: string[] = [];
    renderHook(() => useSample(() => samples.push('s'), 1000));
    act(() => vi.advanceTimersByTime(3000));
    expect(samples).toStrictEqual([]);
    shown('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(samples).toStrictEqual(['s', 's']);
  });

  test('[USESAM-BUS-U03] turned off it does nothing; leaving the screen stops it', () => {
    vi.useFakeTimers();
    shown('visible');
    const samples: string[] = [];
    renderHook(() => useSample(() => samples.push('off'), 1000, false));
    const on = renderHook(() => useSample(() => samples.push('on'), 1000));
    on.unmount();
    act(() => vi.advanceTimersByTime(3000));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(samples).toStrictEqual(['on']);
  });
});
