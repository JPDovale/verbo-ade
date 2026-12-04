import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useHealthWording } from './use-health-wording.hook';

describe('useHealthWording', () => {
  test('[USEHEA-BUS-U01] names the health of the ports and of the sandbox in English', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useHealthWording());
    expect(result.current).toStrictEqual({
      answers: 'answering',
      silent: 'not answering',
      unhealthy: 'running, a service is not answering',
    });
  });

  test('[USEHEA-BUS-U02] names them in Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useHealthWording());
    expect(result.current).toStrictEqual({
      answers: 'respondendo',
      silent: 'sem resposta',
      unhealthy: 'no ar, com um serviço sem resposta',
    });
    document.documentElement.lang = 'en';
  });
});
