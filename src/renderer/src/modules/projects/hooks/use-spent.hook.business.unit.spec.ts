import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useSpent } from './use-spent.hook';

afterEach(cleanup);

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

/** O que o servidor diz que os sandboxes no ar gastam juntos. */
function spent(cpu: number, memory: number) {
  return ok({ spent: { cpu, memory, total: 1024 ** 3 } });
}

describe('useSpent', () => {
  test('[USES0-BUS-U01] starts with nothing, then reads the sum of the project again and again', async () => {
    const main: { answer: unknown } = { answer: spent(12, 1024) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useSpent('/repos/loja', 5));
    expect(result.current).toBe(null);
    await waitFor(() =>
      expect(result.current).toStrictEqual({ cpu: 12, memory: 1024, total: 1024 ** 3 }),
    );
    main.answer = spent(40, 2048);
    await waitFor(() =>
      expect(result.current).toStrictEqual({ cpu: 40, memory: 2048, total: 1024 ** 3 }),
    );
    unmount();
    expect(calls[0]).toStrictEqual({
      channel: 'sandboxes:spent',
      input: { project: '/repos/loja' },
    });
  });

  test('[USES0-BUS-U02] a failed read keeps the last one', async () => {
    const main: { answer: unknown } = { answer: spent(3, 10) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useSpent('/repos/loja', 5));
    await waitFor(() => expect(result.current?.cpu).toBe(3));
    main.answer = fail({ code: 'docker-failed', message: 'sem docker' });
    const seen = calls.length;
    await waitFor(() => expect(calls.length).toBeGreaterThan(seen + 1));
    expect(result.current?.cpu).toBe(3);
    unmount();
  });
});
