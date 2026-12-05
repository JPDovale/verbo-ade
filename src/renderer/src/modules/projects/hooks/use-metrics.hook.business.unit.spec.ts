import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import { useMetrics } from './use-metrics.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

describe('useMetrics', () => {
  test('[USEMET-BUS-U01] reads the selected project again when the metrics, a chat or a test run of the project change', async () => {
    const asks: unknown[] = [];
    window.verbo = bridgeOf(
      verboContracts,
      (_channel, input) => {
        asks.push(input);
        return Promise.resolve(ok({ summary: {}, tasks: [] }));
      },
      bus.subscribe,
    );
    const { result } = renderHook(() => useMetrics('/loja'));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'ready',
        report: { summary: {}, tasks: [] },
      }),
    );
    act(() => bus.emit(metricsEvents.changed.channel, {}));
    await waitFor(() => expect(asks.length).toBe(2));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'c1' }));
    await waitFor(() => expect(asks.length).toBe(3));
    act(() => bus.emit(testsEvents.changed.channel, { project: '/outro', id: 'r1' }));
    act(() => bus.emit(testsEvents.changed.channel, { project: '/loja', id: 'r2' }));
    await waitFor(() =>
      expect(asks).toStrictEqual([
        { project: '/loja' },
        { project: '/loja' },
        { project: '/loja' },
        { project: '/loja' },
      ]),
    );
  });

  test('[USEMET-BUS-U02] a failed read becomes the failed state', async () => {
    window.verbo = bridgeOf(
      verboContracts,
      () => Promise.resolve({ ok: false, error: { code: 'x', message: 'Sem relatório.' } }),
      bus.subscribe,
    );
    const { result, unmount } = renderHook(() => useMetrics('/loja'));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'failed',
        error: { code: 'x', message: 'Sem relatório.' },
      }),
    );
    unmount();
  });
});
