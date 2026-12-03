import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useQueue } from './use-queue.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const base: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit', 'e2e', 'lint'],
  requester: null,
  status: 'running',
  slot: 2,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: null,
  results: [
    { suite: 'unit', status: 'passed', code: 0, seconds: 3, tail: '' },
    { suite: 'e2e', status: 'timeout', code: null, seconds: 60, tail: '' },
  ],
  error: null,
};
const first: TestRun = {
  ...base,
  id: 't-t2',
  slot: 1,
  suites: ['unit'],
  results: [{ suite: 'unit', status: 'failed', code: 1, seconds: 2, tail: '' }],
};
const later: TestRun = {
  ...base,
  id: 't-t4',
  status: 'queued',
  slot: null,
  ahead: 1,
  started: null,
  results: [],
};
const next: TestRun = { ...later, id: 't-t3', ahead: 0, suites: ['unit'] };
const board = (runs: readonly TestRun[]) =>
  ok({ parallel: 2, suites: [], runs, total: runs.length });

describe('useQueue', () => {
  test('[USEQUE-BUS-U01] asks only for what is live and orders it: running by slot, then the queue in order', async () => {
    const calls = mainAnswering({ 'tests:list': board([later, next, first, base]) });
    const { result, unmount } = renderHook(() => useQueue(shop, 60_000));
    expect(result.current).toBe(undefined);
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        running: [first, base],
        queued: [next, later],
        suites: { passed: 1, failed: 2, pending: 5 },
      }),
    );
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'tests:list', input: { project: shop, live: true, limit: 10_000 } },
    ]);
  });

  test('[USEQUE-BUS-U02] nothing live is an empty queue; a queue that does not come is undefined', async () => {
    const answers: Record<string, unknown> = { 'tests:list': board([]) };
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useQueue(shop, 5));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        running: [],
        queued: [],
        suites: { passed: 0, failed: 0, pending: 0 },
      }),
    );
    answers['tests:list'] = fail({ code: 'io-failed', message: 'sem fila' });
    await waitFor(() => expect(result.current).toBe(undefined));
    unmount();
  });

  test('[USEQUE-BUS-U03] reads again and again, keeping the same queue while nothing changes', async () => {
    const answers: Record<string, unknown> = { 'tests:list': board([next]) };
    const calls = mainAnswering(answers);
    const { result, unmount } = renderHook(() => useQueue(shop, 5));
    await waitFor(() => expect(result.current?.queued).toStrictEqual([next]));
    const shown = result.current;
    await waitFor(() => expect(calls.length > 3).toBe(true));
    expect(result.current).toBe(shown);
    answers['tests:list'] = board([{ ...next, status: 'running', slot: 1 }]);
    await waitFor(() =>
      expect(result.current?.running.map((run) => run.id)).toStrictEqual(['t-t3']),
    );
    unmount();
  });
});
