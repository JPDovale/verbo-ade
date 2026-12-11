import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { usePull } from './use-pull.hook';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  shown('visible');
});

/** A janela à mostra ou escondida. */
function shown(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
}

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo o PR na ordem dada (o último se repete). */
function serverAnswering(...answers: unknown[]): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[Math.min(calls.length, answers.length) - 1]);
    },
    bus.subscribe,
  );
  return calls;
}

/** Um pedido do PR do chat. */
const asking = (id: string): Call => ({ channel: 'chats:pull', input: { id } });

const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Login com e-mail',
    state: 'open',
    draft: false,
    author: 'ana',
    head: 'verbo/login',
    base: 'main',
    additions: 12,
    deletions: 3,
    changedFiles: 2,
    commits: 1,
    comments: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    checks: { passed: 1, failed: 0, pending: 0, skipped: 0 },
    review: 'none',
  },
};

const MERGED: ChatPull = { ...PULL, details: { ...PULL.details, state: 'merged' } };

describe('usePull', () => {
  test('[CHPULH-BUS-U01] reads the PR of the chat once when it shows, and none while it has no PR', async () => {
    const asked = serverAnswering(ok({ pull: PULL }));
    const { result } = renderHook(() => usePull('deneb'));
    expect(result.current).toBe(null);
    await waitFor(() => expect(result.current).toStrictEqual(PULL));
    expect(asked).toStrictEqual([asking('deneb')]);
  });

  test('[CHPULH-BUS-U02] a chat without a PR has none, and a disabled one is not asked', async () => {
    const asked = serverAnswering(ok({ pull: null }));
    const { result, rerender } = renderHook(({ on }) => usePull('deneb', on), {
      initialProps: { on: false },
    });
    await act(() => Promise.resolve());
    expect(asked).toStrictEqual([]);
    rerender({ on: true });
    await waitFor(() => expect(asked).toStrictEqual([asking('deneb')]));
    expect(result.current).toBe(null);
  });

  test('[CHPULH-BUS-U03] a change of the chat (a turn ends, a message is seen) does not read it again: only the sampling does', async () => {
    const asked = serverAnswering(ok({ pull: PULL }), ok({ pull: MERGED }));
    const { result } = renderHook(() => usePull('deneb'));
    await waitFor(() => expect(result.current).toStrictEqual(PULL));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'vega' }));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'deneb' }));
    await act(() => Promise.resolve());
    await waitFor(() => expect(result.current).toStrictEqual(PULL));
    expect(asked).toStrictEqual([asking('deneb')]);
  });

  test('[CHPULH-BUS-U04] reads again every minute while it shows, and a failed read keeps the last one', async () => {
    // Só o intervalo da amostragem é de mentira: o waitFor segue com o relógio de verdade.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const asked = serverAnswering(
      ok({ pull: PULL }),
      fail({ code: 'code-host-unavailable', message: 'GitHub fora do ar.' }),
    );
    const { result } = renderHook(() => usePull('deneb'));
    await act(() => Promise.resolve());
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual(PULL);
    await act(async () => {
      vi.advanceTimersByTime(60 * 1000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(asked).toStrictEqual([asking('deneb'), asking('deneb')]);
    expect(result.current).toStrictEqual(PULL);
  });

  test('[CHPULH-BUS-U05] with the window hidden it does not ask the server, not even when it shows up', async () => {
    shown('hidden');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const asked = serverAnswering(ok({ pull: PULL }));
    const { result } = renderHook(() => usePull('deneb'));
    await act(async () => {
      vi.advanceTimersByTime(5 * 60 * 1000);
      await Promise.resolve();
    });
    expect(asked).toStrictEqual([]);
    expect(result.current).toBe(null);
  });

  test('[CHPULH-BUS-U06] when the window shows again it reads the PR, even if it was hidden when the chat appeared', async () => {
    shown('hidden');
    const asked = serverAnswering(ok({ pull: PULL }));
    const { result } = renderHook(() => usePull('deneb'));
    await act(() => Promise.resolve());
    shown('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(result.current).toStrictEqual(PULL));
    expect(asked).toStrictEqual([asking('deneb')]);
  });
});
