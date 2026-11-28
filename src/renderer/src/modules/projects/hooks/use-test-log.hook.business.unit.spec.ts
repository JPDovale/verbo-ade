import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useTestLog } from './use-test-log.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo sempre o que está em `main.answer`. */
function mainAnswering(main: { answer: unknown }): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(main.answer);
  });
  return calls;
}

/** As leituras de uma execução. */
function readsOf(calls: readonly Call[], id: string): Call[] {
  return calls.filter((call) => JSON.stringify(call.input) === JSON.stringify({ id }));
}

describe('useTestLog', () => {
  test('[USETES-BUS-U01] a run going on starts empty, then reads its output again and again', async () => {
    const main: { answer: unknown } = { answer: ok({ text: '▸ unit: pnpm test\n' }) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useTestLog('t-t1', true, 5));
    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe('▸ unit: pnpm test\n'));
    main.answer = ok({ text: '▸ unit: pnpm test\nok\n' });
    await waitFor(() => expect(result.current).toBe('▸ unit: pnpm test\nok\n'));
    unmount();
    expect(calls.every((call) => call.channel === 'tests:log')).toBe(true);
    expect(calls[0]).toStrictEqual({ channel: 'tests:log', input: { id: 't-t1' } });
  });

  test('[USETES-BUS-U02] a finished run is read only once, while a live one keeps being read', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'fim\n' }) };
    const calls = mainAnswering(main);
    const done = renderHook(() => useTestLog('t-done', false, 5));
    const live = renderHook(() => useTestLog('t-live', true, 5));
    await waitFor(() => expect(done.result.current).toBe('fim\n'));
    await waitFor(() => expect(readsOf(calls, 't-live').length > 3).toBe(true));
    expect(readsOf(calls, 't-done')).toStrictEqual([
      { channel: 'tests:log', input: { id: 't-done' } },
    ]);
    done.unmount();
    live.unmount();
  });

  test('[USETES-BUS-U03] a failed read keeps what there was', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'parte\n' }) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useTestLog('t-t1', true, 5));
    await waitFor(() => expect(result.current).toBe('parte\n'));
    main.answer = fail({ code: 'not-found', message: 'A execução t-t1 não existe.' });
    const read = calls.length;
    await waitFor(() => expect(calls.length > read + 1).toBe(true));
    expect(result.current).toBe('parte\n');
    unmount();
  });
});
