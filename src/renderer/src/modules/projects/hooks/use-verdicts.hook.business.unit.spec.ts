import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useVerdicts } from './use-verdicts.hook';

describe('useVerdicts', () => {
  test('[USEVER-BUS-U01] names each outcome in the app language, with one colour per outcome', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useVerdicts());
    expect(result.current.order.map((verdict) => result.current.tone(verdict))).toStrictEqual([
      'positive',
      'violet',
      'info',
      'amber',
      'accent',
      'danger',
      'idle',
      'track',
    ]);
    expect(result.current.order.map((verdict) => result.current.label(verdict))).toStrictEqual([
      'Aceito',
      'Mergeado · em observação',
      'Aberto',
      'Requer revisão',
      'Corrigido após merge',
      'Revertido',
      'Fechado',
      'Sem PR',
    ]);
  });
});
