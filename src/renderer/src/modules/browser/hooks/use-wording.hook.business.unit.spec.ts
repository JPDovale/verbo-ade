import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording (browser)', () => {
  test('[USEWOR-BUS-U01] speaks English by default, with who uses the tab (an agent, without a title)', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.browser).toBe('Browser');
    expect(result.current.address).toBe('Address or search');
    expect(result.current.usedBy('Conferir a loja')).toBe('used by Conferir a loja');
    expect(result.current.usedBy('')).toBe('used by an agent');
  });

  test('[USEWOR-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.browser).toBe('Navegador');
    expect(result.current.newTab).toBe('Nova aba');
    expect(result.current.usedBy('')).toBe('usada por um agente');
    document.documentElement.lang = 'en';
  });
});
