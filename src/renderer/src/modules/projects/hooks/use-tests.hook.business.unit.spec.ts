import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useTests } from './use-tests.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const shop = '/home/ana/loja';
const queued: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit'],
  requester: null,
  status: 'queued',
  slot: null,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};
const suites = [{ id: 'unit', run: 'pnpm test', timeout: 1800 }];
const empty = { parallel: 2, suites, runs: [] };
const broken = { code: 'io-failed', message: 'sem fila' };

describe('useTests', () => {
  test('[USET0-BUS-U01] starts loading, then shows the board of the project it asked for', async () => {
    const calls = mainAnswering({ 'tests:list': ok({ ...empty, runs: [queued] }) });
    const { result, unmount } = renderHook(() => useTests(shop));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        board: { ...empty, runs: [queued] },
      }),
    );
    unmount();
    expect(calls).toStrictEqual([{ channel: 'tests:list', input: { project: shop, limit: 50 } }]);
  });

  test('[USET0-BUS-U02] a board that does not come is the failed state', async () => {
    mainAnswering({ 'tests:list': fail(broken) });
    const { result, unmount } = renderHook(() => useTests(shop));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
    unmount();
  });

  test('[USET0-BUS-U03] reads the board again when the server says a run of the project changed, keeping the same state while nothing changes', async () => {
    const answers: Record<string, unknown> = { 'tests:list': ok(empty) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useTests(shop));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', board: empty }),
    );
    const first = result.current.state;
    act(() => bus.emit(testsEvents.changed.channel, { project: shop, id: 'r1' }));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(result.current.state).toBe(first);
    answers['tests:list'] = ok({ ...empty, runs: [queued] });
    act(() => bus.emit(testsEvents.changed.channel, { project: '/home/ana/outro', id: 'r9' }));
    act(() => bus.emit(testsEvents.changed.channel, { project: shop, id: 'r1' }));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        board: { ...empty, runs: [queued] },
      }),
    );
    expect(calls.length).toBe(3);
  });

  test('[USET0-BUS-U04] run asks for the suites of the folder and reads the board again, handing back the error if any', async () => {
    const answers: Record<string, unknown> = {
      'tests:list': ok(empty),
      'tests:run': ok(queued),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useTests(shop));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['tests:list'] = ok({ ...empty, runs: [queued] });
    expect(await act(() => result.current.run(shop, ['unit']))).toBe(undefined);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      board: { ...empty, runs: [queued] },
    });
    answers['tests:run'] = fail({ code: 'no-tests', message: 'Sem testes.' });
    expect(await act(() => result.current.run('/home/ana/outra', []))).toStrictEqual({
      code: 'no-tests',
      message: 'Sem testes.',
    });
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'tests:list', input: { project: shop, limit: 50 } },
      { channel: 'tests:run', input: { source: shop, suites: ['unit'] } },
      { channel: 'tests:list', input: { project: shop, limit: 50 } },
      { channel: 'tests:run', input: { source: '/home/ana/outra', suites: [] } },
      { channel: 'tests:list', input: { project: shop, limit: 50 } },
    ]);
  });

  test('[USET0-BUS-U05] cancel asks to cancel the run and reads the board again, handing back the error if any', async () => {
    const cancelled: TestRun = { ...queued, status: 'cancelled' };
    const answers: Record<string, unknown> = {
      'tests:list': ok({ ...empty, runs: [queued] }),
      'tests:cancel': ok(cancelled),
    };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useTests(shop));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['tests:list'] = ok({ ...empty, runs: [cancelled] });
    expect(await act(() => result.current.cancel('t-t1'))).toBe(undefined);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      board: { ...empty, runs: [cancelled] },
    });
    answers['tests:cancel'] = fail({ code: 'not-found', message: 'A execução t-x não existe.' });
    expect(await act(() => result.current.cancel('t-x'))).toStrictEqual({
      code: 'not-found',
      message: 'A execução t-x não existe.',
    });
    unmount();
    expect(calls.filter((call) => call.channel === 'tests:cancel')).toStrictEqual([
      { channel: 'tests:cancel', input: { id: 't-t1' } },
      { channel: 'tests:cancel', input: { id: 't-x' } },
    ]);
    expect(calls).toHaveLength(5);
  });
});
