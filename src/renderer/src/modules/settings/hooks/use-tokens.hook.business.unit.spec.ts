import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { tokensEvents } from '../../../../../shared/contracts/tokens.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { TokensSummary } from '../../../../../shared/schemas/tokens.schema';
import { useTokens } from './use-tokens.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo o uso na ordem dada (o último se repete). */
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

const NONE = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

const EMPTY: TokensSummary = {
  total: NONE,
  days: [],
  accounts: [],
  agents: [],
  models: [],
  projects: [],
};

const SPENT: TokensSummary = {
  ...EMPTY,
  total: { input: 1200, cacheRead: 1000, cacheWrite: 100, output: 300 },
};

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe('useTokens', () => {
  test('[STTOKK-BUS-U01] reads the usage of the period in the time zone of the machine', async () => {
    const calls = serverAnswering(ok(SPENT));
    const { result } = renderHook(() => useTokens(7));
    expect(result.current).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'ready', summary: SPENT }));
    expect(calls).toStrictEqual([{ channel: 'tokens:summary', input: { days: 7, timeZone } }]);
  });

  test('[STTOKK-BUS-U02] reads again when a turn records its tokens', async () => {
    const calls = serverAnswering(ok(EMPTY), ok(SPENT));
    const { result } = renderHook(() => useTokens(30));
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'ready', summary: EMPTY }));
    act(() => bus.emit(tokensEvents.changed.channel, {}));
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'ready', summary: SPENT }));
    expect(calls).toHaveLength(2);
  });

  test('[STTOKK-BUS-U03] another period keeps the last one until it arrives, and a refusal says why', async () => {
    const refused = { code: 'io-failed', message: 'Não deu para ler o uso.' };
    const calls = serverAnswering(ok(SPENT), fail(refused));
    const { result, rerender } = renderHook(({ days }) => useTokens(days), {
      initialProps: { days: 7 },
    });
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'ready', summary: SPENT }));
    rerender({ days: 90 });
    expect(result.current).toStrictEqual({ status: 'ready', summary: SPENT });
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'failed', error: refused }));
    expect(calls.map(({ input }) => input)).toStrictEqual([
      { days: 7, timeZone },
      { days: 90, timeZone },
    ]);
  });
});
