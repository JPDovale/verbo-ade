import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useSignal } from './use-signal.hook';

describe('useSignal', () => {
  test('[USESIG-BUS-U01] connected is green, connecting pulses, and every other state is red, each named in the language of the interface', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useSignal());
    expect(result.current('connected')).toStrictEqual({ tone: 'positive', label: 'Conectada' });
    expect(result.current('connecting')).toStrictEqual({ tone: 'pending', label: 'Conectando' });
    expect(result.current('offline')).toStrictEqual({ tone: 'danger', label: 'Sem resposta' });
    expect(result.current('untrusted')).toStrictEqual({
      tone: 'danger',
      label: 'Chave não conferida',
    });
    expect(result.current('unauthorized')).toStrictEqual({
      tone: 'danger',
      label: 'Acesso negado',
    });
    expect(result.current('missing')).toStrictEqual({
      tone: 'danger',
      label: 'Servidor não instalado',
    });
    expect(result.current('stopped')).toStrictEqual({ tone: 'danger', label: 'Servidor parado' });
    expect(result.current('incompatible')).toStrictEqual({
      tone: 'danger',
      label: 'Versão incompatível',
    });
    document.documentElement.lang = 'en';
  });

  test('[USESIG-BUS-U02] in English, the same states', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useSignal());
    expect(result.current('connected')).toStrictEqual({ tone: 'positive', label: 'Connected' });
    expect(result.current('stopped')).toStrictEqual({ tone: 'danger', label: 'Server stopped' });
  });
});
