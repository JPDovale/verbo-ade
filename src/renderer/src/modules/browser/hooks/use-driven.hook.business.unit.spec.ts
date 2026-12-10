import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useDriven } from './use-driven.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade, com o navegador respondendo o que `answers` tiver agora (e contando as leituras). */
function mainAnswering(answers: Record<string, unknown>): { reads: number } {
  const counted = { reads: 0 };
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      counted.reads += 1;
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return counted;
}

const state = (driven: number) => ok({ tabs: [], active: null, driven });

/** O processo principal avisa que o navegador mudou. */
function changed(): void {
  act(() => bus.emit(browserEvents.changed.channel, {}));
}

describe('useDriven', () => {
  test('[USEDRI-BUS-U01] what agents did before the screen opened does not count; each new drive does', async () => {
    const answers: Record<string, unknown> = { 'browser:state': state(4) };
    const counted = mainAnswering(answers);
    const driven: string[] = [];
    renderHook(() => useDriven((chat) => driven.push(`abrir:${String(chat)}`)));
    await waitFor(() => expect(counted.reads).toBe(1));
    changed();
    await waitFor(() => expect(counted.reads).toBe(2));
    expect(driven).toStrictEqual([]);
    answers['browser:state'] = state(5);
    changed();
    await waitFor(() => expect(driven).toStrictEqual(['abrir:null']));
  });

  test('[USEDRI-BUS-U02] a reading that fails changes nothing', async () => {
    const answers: Record<string, unknown> = {
      'browser:state': fail({ code: 'x', message: 'sem navegador' }),
    };
    const counted = mainAnswering(answers);
    const driven: string[] = [];
    renderHook(() => useDriven(() => driven.push('abrir')));
    await waitFor(() => expect(counted.reads).toBe(1));
    answers['browser:state'] = state(3);
    changed();
    await waitFor(() => expect(counted.reads).toBe(2));
    expect(driven).toStrictEqual([]);
  });

  test('[USEDRI-BUS-U03] tells the chat that owns the active tab, so only its context follows it', async () => {
    const tab = {
      id: 'b2',
      url: 'http://localhost:5173/',
      title: 'Loja',
      loading: false,
      back: false,
      forward: false,
      owner: { chat: 'loja', title: 'Conferir a loja' },
    };
    const answers: Record<string, unknown> = { 'browser:state': state(1) };
    const counted = mainAnswering(answers);
    const driven: (string | null)[] = [];
    renderHook(() => useDriven((chat) => driven.push(chat)));
    await waitFor(() => expect(counted.reads).toBe(1));
    answers['browser:state'] = ok({ tabs: [tab], active: 'b2', driven: 2 });
    changed();
    await waitFor(() => expect(driven).toStrictEqual(['loja']));
  });
});
