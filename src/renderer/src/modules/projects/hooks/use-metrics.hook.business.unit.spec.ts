import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { useMetrics } from './use-metrics.hook';

describe('useMetrics', () => {
  test('[USEMET-BUS-U01] reads the selected project again on its own while open', async () => {
    const asks: unknown[] = [];
    window.verbo = bridgeOf(verboContracts, (_channel, input) => {
      asks.push(input);
      return Promise.resolve(ok({ summary: {}, tasks: [] }));
    });
    const { result, unmount } = renderHook(() => useMetrics('/loja', 10));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'ready',
        report: { summary: {}, tasks: [] },
      }),
    );
    await waitFor(() =>
      expect(asks.slice(0, 2)).toStrictEqual([{ project: '/loja' }, { project: '/loja' }]),
    );
    unmount();
  });

  test('[USEMET-BUS-U02] a failed read becomes the failed state', async () => {
    window.verbo = bridgeOf(verboContracts, () =>
      Promise.resolve({ ok: false, error: { code: 'x', message: 'Sem relatório.' } }),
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
