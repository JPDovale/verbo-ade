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

  test('[SHWRDH-BUS-U03] names the machine usage, its cores and its memory in each language', () => {
    document.documentElement.lang = 'en';
    const { result, rerender } = renderHook(() => useWording());
    expect(result.current.machine).toBe('Machine usage');
    expect(result.current.cores(1)).toBe('1 core');
    expect(result.current.cores(16)).toBe('16 cores');
    expect(result.current.gigabytes(1536 * 1024 ** 3, 2048 * 1024 ** 3)).toBe('1,536.0/2,048.0 GB');
    document.documentElement.lang = 'pt';
    rerender();
    expect(result.current.memory).toBe('Memória');
    expect(result.current.cores(8)).toBe('8 núcleos');
    expect(result.current.gigabytes(6.5 * 1024 ** 3, 16 * 1024 ** 3)).toBe('6,5/16,0 GB');
    document.documentElement.lang = 'en';
  });
});
