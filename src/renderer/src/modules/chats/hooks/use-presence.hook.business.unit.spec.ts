import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { usePresence } from './use-presence.hook';

describe('usePresence', () => {
  test('[USEPRE-BUS-U01] the app is in the foreground while its window is focused, and stops being when it loses focus', () => {
    const focused = { value: true };
    document.hasFocus = () => focused.value;
    const { result } = renderHook(() => usePresence());
    expect(result.current).toBe(true);
    focused.value = false;
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(result.current).toBe(false);
    focused.value = true;
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe(true);
  });
});
