import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useMachine } from './use-machine.hook';

const GB = 1024 ** 3;
const calm = { cpu: 12, cores: 8, memory: { used: 10 * GB, total: 32 * GB } };
const busy = { cpu: 97, cores: 8, memory: { used: 30 * GB, total: 32 * GB } };

/** A ponte respondendo cada leitura com a próxima resposta da lista (a última se repete). */
function answering(answers: readonly unknown[]): string[] {
  const calls: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    calls.push(channel);
    return Promise.resolve(answers[Math.min(calls.length, answers.length) - 1]);
  });
  return calls;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('useMachine', () => {
  test('[SHMCHH-BUS-U01] reads on mount and again every two seconds, with the latest reading', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const calls = answering([ok(calm), ok(busy)]);
    const { result, unmount } = renderHook(() => useMachine());
    expect(result.current).toBe(null);
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual(calm);
    act(() => vi.advanceTimersByTime(2000));
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual(busy);
    expect(calls).toStrictEqual(['machine:usage', 'machine:usage']);
    unmount();
  });

  test('[SHMCHH-BUS-U02] a failed read keeps the last one, and the window coming back reads at once', async () => {
    const calls = answering([ok(calm), fail({ code: 'io-failed', message: 'sem /proc' })]);
    const { result, unmount } = renderHook(() => useMachine(60_000));
    await act(() => Promise.resolve());
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual(calm);
    expect(calls).toStrictEqual(['machine:usage', 'machine:usage']);
    unmount();
  });

  test('[SHMCHH-BUS-U03] stops reading when it leaves the screen', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const calls = answering([ok(calm)]);
    const { unmount } = renderHook(() => useMachine());
    await act(() => Promise.resolve());
    unmount();
    vi.advanceTimersByTime(6000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toStrictEqual(['machine:usage']);
  });

  test('[SHMCHH-BUS-U04] turned off, it reads nothing: the usage comes with the other machines, in one request', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const calls = answering([ok(calm)]);
    const { result, rerender, unmount } = renderHook(
      ({ enabled }: { readonly enabled: boolean }) => useMachine(2000, enabled),
      { initialProps: { enabled: false } },
    );
    await act(() => Promise.resolve());
    act(() => vi.advanceTimersByTime(6000));
    expect(result.current).toBe(null);
    expect(calls).toStrictEqual([]);
    rerender({ enabled: true });
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual(calm);
    expect(calls).toStrictEqual(['machine:usage']);
    unmount();
  });
});
