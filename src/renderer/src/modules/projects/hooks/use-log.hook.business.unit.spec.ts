import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useLog } from './use-log.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo sempre o que está em `main.answer`. */
function mainAnswering(main: { answer: unknown }): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(main.answer);
    },
    bus.subscribe,
  );
  return calls;
}

/** O servidor avisa que a aplicação do sandbox escreveu. */
function wrote(id = 'login'): void {
  act(() => bus.emit(sandboxesEvents.wrote.channel, { id }));
}

describe('useLog', () => {
  test('[USELOG-BUS-U01] starts empty, reads what the app of the sandbox wrote and, at each notice that it wrote, only what came after', async () => {
    const main: { answer: unknown } = { answer: ok({ text: '> vite\n', start: 0, next: 7 }) };
    const calls = mainAnswering(main);
    const { result } = renderHook(() => useLog('login'));
    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe('> vite\n'));
    main.answer = ok({ text: 'ready in 300 ms\n', start: 7, next: 23 });
    wrote('outro');
    wrote();
    await waitFor(() => expect(result.current).toBe('> vite\nready in 300 ms\n'));
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:log', input: { id: 'login' } },
      { channel: 'sandboxes:log', input: { id: 'login', from: 7 } },
    ]);
  });

  test('[USELOG-BUS-U02] a failed read keeps what there was (nothing, at first)', async () => {
    const main: { answer: unknown } = { answer: fail({ code: 'io-failed', message: 'sem log' }) };
    const calls = mainAnswering(main);
    const { result } = renderHook(() => useLog('login'));
    await waitFor(() =>
      expect(calls).toStrictEqual([{ channel: 'sandboxes:log', input: { id: 'login' } }]),
    );
    expect(result.current).toBe('');
  });

  test('[USELOG-BUS-U03] after a good read, a failed one keeps the text read', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'subiu\n', start: 0, next: 6 }) };
    const calls = mainAnswering(main);
    const { result } = renderHook(() => useLog('login'));
    await waitFor(() => expect(result.current).toBe('subiu\n'));
    main.answer = fail({ code: 'io-failed', message: 'sem log' });
    wrote();
    await waitFor(() => expect(calls.length).toBe(2));
    expect(result.current).toBe('subiu\n');
  });

  test('[USELOG-BUS-U04] a piece that does not continue what was read (the output restarted) stands alone', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'antes\n', start: 0, next: 6 }) };
    mainAnswering(main);
    const { result } = renderHook(() => useLog('login'));
    await waitFor(() => expect(result.current).toBe('antes\n'));
    main.answer = ok({ text: 'de novo\n', start: 0, next: 8 });
    wrote();
    await waitFor(() => expect(result.current).toBe('de novo\n'));
  });
});
