import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import { usePulls } from './use-pulls.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

describe('usePulls', () => {
  test('[USEPUL-BUS-U01] groups the pull request links by their own chat', async () => {
    const first = {
      chat: 'leader',
      project: '/loja',
      url: 'https://github.com/ana/loja/pull/1',
      openedByAgent: true,
      verdict: 'open',
      events: [],
    };
    const second = { ...first, chat: 'delegate', url: 'https://github.com/ana/loja/pull/2' };
    window.verbo = bridgeOf(
      verboContracts,
      () => Promise.resolve(ok({ pulls: [first, second] })),
      bus.subscribe,
    );
    const { result, unmount } = renderHook(() => usePulls(true));
    await waitFor(() =>
      expect([...result.current]).toStrictEqual([
        ['leader', [first]],
        ['delegate', [second]],
      ]),
    );
    unmount();
  });

  test('[USEPUL-BUS-U02] reads again when the metrics change; turned off, reads nothing', async () => {
    const calls: string[] = [];
    window.verbo = bridgeOf(
      verboContracts,
      (channel) => {
        calls.push(channel);
        return Promise.resolve(ok({ pulls: [] }));
      },
      bus.subscribe,
    );
    renderHook(() => usePulls(false));
    const on = renderHook(() => usePulls(true));
    await waitFor(() => expect(calls).toStrictEqual(['metrics:pulls']));
    act(() => bus.emit(metricsEvents.changed.channel, {}));
    await waitFor(() => expect(calls).toStrictEqual(['metrics:pulls', 'metrics:pulls']));
    expect([...on.result.current]).toStrictEqual([]);
  });
});
