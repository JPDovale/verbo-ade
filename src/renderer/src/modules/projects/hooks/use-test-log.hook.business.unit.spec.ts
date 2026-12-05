import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useTestLog } from './use-test-log.hook';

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

describe('useTestLog', () => {
  test('[USETES-BUS-U01] a run starts empty, reads its output and, at each notice that it wrote, only what came after', async () => {
    const main: { answer: unknown } = {
      answer: ok({ text: '▸ unit: pnpm test\n', start: 0, next: 18 }),
    };
    const calls = mainAnswering(main);
    const { result } = renderHook(() => useTestLog('t-t1'));
    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe('▸ unit: pnpm test\n'));
    main.answer = ok({ text: 'ok\n', start: 18, next: 21 });
    act(() => bus.emit(testsEvents.wrote.channel, { id: 't-t1' }));
    await waitFor(() => expect(result.current).toBe('▸ unit: pnpm test\nok\n'));
    expect(calls).toStrictEqual([
      { channel: 'tests:log', input: { id: 't-t1' } },
      { channel: 'tests:log', input: { id: 't-t1', from: 18 } },
    ]);
  });

  test('[USETES-BUS-U02] the run is read again when it changes (it ends), and not for notices about other runs', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'fim\n', start: 0, next: 4 }) };
    const calls = mainAnswering(main);
    const { result } = renderHook(() => useTestLog('t-done'));
    await waitFor(() => expect(result.current).toBe('fim\n'));
    act(() => bus.emit(testsEvents.wrote.channel, { id: 't-live' }));
    act(() => bus.emit(testsEvents.changed.channel, { project: '/home/ana/loja', id: 't-live' }));
    act(() => bus.emit(testsEvents.changed.channel, { project: '/home/ana/loja', id: 't-done' }));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'tests:log', input: { id: 't-done' } },
        { channel: 'tests:log', input: { id: 't-done', from: 4 } },
      ]),
    );
  });

  test('[USETES-BUS-U03] a failed read keeps what there was', async () => {
    const main: { answer: unknown } = { answer: ok({ text: 'parte\n', start: 0, next: 6 }) };
    const calls = mainAnswering(main);
    const { result } = renderHook(() => useTestLog('t-t1'));
    await waitFor(() => expect(result.current).toBe('parte\n'));
    main.answer = fail({ code: 'not-found', message: 'A execução t-t1 não existe.' });
    act(() => bus.emit(testsEvents.wrote.channel, { id: 't-t1' }));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(result.current).toBe('parte\n');
  });
});
