import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useDriven } from './use-driven.hook';

/** A ponte de verdade, com o navegador respondendo o que `answers` tiver agora (e contando as leituras). */
function mainAnswering(answers: Record<string, unknown>): { reads: number } {
  const counted = { reads: 0 };
  window.verbo = bridgeOf(verboContracts, (channel) => {
    counted.reads += 1;
    return Promise.resolve(answers[channel]);
  });
  return counted;
}

const state = (driven: number) => ok({ tabs: [], active: null, driven });

describe('useDriven', () => {
  test('[USEDRI-BUS-U01] what agents did before the screen opened does not count; each new drive does', async () => {
    const answers: Record<string, unknown> = { 'browser:state': state(4) };
    const counted = mainAnswering(answers);
    const driven: string[] = [];
    const { unmount } = renderHook(() => useDriven(() => driven.push('abrir'), 5));
    await waitFor(() => expect(counted.reads > 2).toBe(true));
    expect(driven).toStrictEqual([]);
    answers['browser:state'] = state(5);
    await waitFor(() => expect(driven).toStrictEqual(['abrir']));
    unmount();
  });

  test('[USEDRI-BUS-U02] a reading that fails changes nothing', async () => {
    const answers: Record<string, unknown> = {
      'browser:state': fail({ code: 'x', message: 'sem navegador' }),
    };
    const counted = mainAnswering(answers);
    const driven: string[] = [];
    const { unmount } = renderHook(() => useDriven(() => driven.push('abrir'), 5));
    await waitFor(() => expect(counted.reads > 2).toBe(true));
    answers['browser:state'] = state(3);
    await waitFor(() => expect(counted.reads > 5).toBe(true));
    expect(driven).toStrictEqual([]);
    unmount();
  });
});
