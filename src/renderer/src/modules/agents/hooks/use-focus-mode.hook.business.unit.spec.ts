import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useFocusMode } from './use-focus-mode.hook';

describe('useFocusMode', () => {
  test('[USEFOC-BUS-U01] is off with nothing kept on this device; choosing turns it on and off, and is kept', () => {
    localStorage.clear();
    const { result } = renderHook(() => useFocusMode());
    expect(result.current.on).toBe(false);
    act(() => result.current.choose(true));
    expect(result.current.on).toBe(true);
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('on');
    act(() => result.current.choose(false));
    expect(result.current.on).toBe(false);
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('off');
  });

  test('[USEFOC-BUS-U02] reads what is kept: on is on, and anything else is off', () => {
    localStorage.clear();
    localStorage.setItem('verbo-ade.focus-mode', 'on');
    expect(renderHook(() => useFocusMode()).result.current.on).toBe(true);
    localStorage.setItem('verbo-ade.focus-mode', 'sim');
    expect(renderHook(() => useFocusMode()).result.current.on).toBe(false);
  });

  test('[USEFOC-BUS-U03] two instances stay in step', () => {
    localStorage.clear();
    const settings = renderHook(() => useFocusMode());
    const desk = renderHook(() => useFocusMode());
    act(() => settings.result.current.choose(true));
    expect(desk.result.current.on).toBe(true);
    act(() => desk.result.current.choose(false));
    expect(settings.result.current.on).toBe(false);
  });
});
