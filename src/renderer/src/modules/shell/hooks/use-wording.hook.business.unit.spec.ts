import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording (shell)', () => {
  test('[SHWRDH-BUS-U01] speaks English by default, with the reset time in the zone of who uses it', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.usageOf('Casa')).toBe('Usage of Casa');
    expect(result.current.plan('max')).toBe('max plan');
    expect(result.current.quotaWindows.session).toBe('5 hours');
    expect(result.current.resets('2026-11-27T07:10:54.000Z').startsWith('Resets ')).toBe(true);
    expect(result.current.updateReady('1.1.0')).toBe('Version 1.1.0 is ready: restart to update');
  });

  test('[SHWRDH-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.usageOf('Casa')).toBe('Uso de Casa');
    expect(result.current.quotaWindows.weekly).toBe('Semana');
    expect(result.current.usageUnknown).toBe('Não deu para ler o uso agora.');
    expect(result.current.updateReady('1.1.0')).toBe(
      'A versão 1.1.0 está pronta: reiniciar para atualizar',
    );
    document.documentElement.lang = 'en';
  });
});
