import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { machineEvents } from '../../../../../shared/contracts/machine.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useLimits } from './use-limits.hook';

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

/** Os limites gravados nesta máquina: os testes com teto, os sandboxes sem, os comandos com teto. */
const limits = { tests: 2, sandboxes: null, commands: 8 };

describe('useLimits', () => {
  test('[STULIM-BUS-U01] reads the three limits of the machine, loading until they come', async () => {
    const calls = mainAnswering({ 'machine:limits': ok(limits) });
    const { result, unmount } = renderHook(() => useLimits());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', limits }));
    unmount();
    expect(calls).toStrictEqual([{ channel: 'machine:limits', input: {} }]);
  });

  test('[STULIM-BUS-U02] saving a number asks machine:limit with the three limits, gives no error and keeps what was saved', async () => {
    const saved = { tests: 2, sandboxes: 4, commands: 8 };
    const calls = mainAnswering({ 'machine:limits': ok(limits), 'machine:limit': ok(saved) });
    const { result } = renderHook(() => useLimits());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', limits }));
    expect(await act(() => result.current.save(saved))).toBe(null);
    expect(calls).toStrictEqual([
      { channel: 'machine:limits', input: {} },
      { channel: 'machine:limit', input: saved },
    ]);
    expect(result.current.state).toStrictEqual({ status: 'ready', limits: saved });
  });

  test('[STULIM-BUS-U03] a save that fails gives its message and keeps the limits read', async () => {
    mainAnswering({
      'machine:limits': ok(limits),
      'machine:limit': fail({ code: 'io-failed', message: 'Não deu para gravar o machine.yaml.' }),
    });
    const { result } = renderHook(() => useLimits());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', limits }));
    expect(await act(() => result.current.save({ ...limits, tests: 6 }))).toBe(
      'Não deu para gravar o machine.yaml.',
    );
    expect(result.current.state).toStrictEqual({ status: 'ready', limits });
  });

  test('[STULIM-BUS-U04] is read again when the server says the limits of the machine changed', async () => {
    const answers: Record<string, unknown> = { 'machine:limits': ok(limits) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLimits());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', limits }));
    const changed = { tests: null, sandboxes: 3, commands: 16 };
    answers['machine:limits'] = ok(changed);
    act(() => bus.emit(machineEvents.changed.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', limits: changed }),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual(['machine:limits', 'machine:limits']);
  });

  test('[STULIM-BUS-U05] a reading that fails is the failed state, with the message', async () => {
    mainAnswering({
      'machine:limits': fail({ code: 'io-failed', message: 'O machine.yaml está quebrado.' }),
    });
    const { result } = renderHook(() => useLimits());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'failed',
        message: 'O machine.yaml está quebrado.',
      }),
    );
  });
});
