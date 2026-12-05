import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useUsage } from './use-usage.hook';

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

/** O que o servidor diz que um sandbox gasta. */
function spent(cpu: number, memory: number) {
  return ok({ usage: [{ id: 'loja-t1', cpu, memory, total: 1024 ** 3 }] });
}

describe('useUsage', () => {
  test('[USEUSG-BUS-U01] starts empty, then reads what each sandbox of the project spends, again and again', async () => {
    const main: { answer: unknown } = { answer: spent(12, 1024) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useUsage('/repos/loja', 5));
    expect([...result.current.entries()]).toStrictEqual([]);
    await waitFor(() =>
      expect(result.current.get('loja-t1')).toStrictEqual({
        id: 'loja-t1',
        cpu: 12,
        memory: 1024,
        total: 1024 ** 3,
      }),
    );
    main.answer = spent(40, 2048);
    await waitFor(() =>
      expect(result.current.get('loja-t1')).toStrictEqual({
        id: 'loja-t1',
        cpu: 40,
        memory: 2048,
        total: 1024 ** 3,
      }),
    );
    unmount();
    expect(calls[0]).toStrictEqual({
      channel: 'sandboxes:usage',
      input: { project: '/repos/loja' },
    });
  });

  test('[USEUSG-BUS-U02] without a project nothing is read', () => {
    const calls = mainAnswering({ answer: spent(1, 1) });
    const { result, unmount } = renderHook(() => useUsage(undefined, 5));
    expect([calls, [...result.current.entries()]]).toStrictEqual([[], []]);
    unmount();
  });

  test('[USEUSG-BUS-U03] a failed read keeps the last one', async () => {
    const main: { answer: unknown } = { answer: spent(3, 10) };
    const calls = mainAnswering(main);
    const { result, unmount } = renderHook(() => useUsage('/repos/loja', 5));
    await waitFor(() => expect(result.current.get('loja-t1')?.cpu).toBe(3));
    main.answer = fail({ code: 'docker-failed', message: 'sem docker' });
    const read = calls.length;
    await waitFor(() => expect(calls.length > read + 1).toBe(true));
    expect(result.current.get('loja-t1')).toStrictEqual({
      id: 'loja-t1',
      cpu: 3,
      memory: 10,
      total: 1024 ** 3,
    });
    unmount();
  });
});
