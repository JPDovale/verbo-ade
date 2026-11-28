import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useLog } from './use-log.hook';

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

describe('useLog', () => {
  test('[USELOG-BUS-U01] starts empty, then reads what the app of the sandbox wrote, again and again', async () => {
    const main: { answer: unknown } = { answer: ok({ text: '> vite\n' }) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useLog('login', 5));
    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe('> vite\n'));
    main.answer = ok({ text: '> vite\nready in 300 ms\n' });
    await waitFor(() => expect(result.current).toBe('> vite\nready in 300 ms\n'));
    unmount();
    expect(calls.every((call) => call.channel === 'sandboxes:log')).toBe(true);
    expect(calls[0]).toStrictEqual({ channel: 'sandboxes:log', input: { id: 'login' } });
  });

  test('[USELOG-BUS-U02] a failed read keeps what there was (nothing, at first)', async () => {
    const main: { answer: unknown } = { answer: fail({ code: 'io-failed', message: 'sem log' }) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useLog('login', 60_000));
    await waitFor(() =>
      expect(calls).toStrictEqual([{ channel: 'sandboxes:log', input: { id: 'login' } }]),
    );
    expect(result.current).toBe('');
    unmount();
  });

  test('[USELOG-BUS-U03] after a good read, a failed one keeps the text read', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'subiu\n' }) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useLog('login', 5));
    await waitFor(() => expect(result.current).toBe('subiu\n'));
    main.answer = fail({ code: 'io-failed', message: 'sem log' });
    const read = calls.length;
    await waitFor(() => expect(calls.length > read + 1).toBe(true));
    expect(result.current).toBe('subiu\n');
    unmount();
  });
});
