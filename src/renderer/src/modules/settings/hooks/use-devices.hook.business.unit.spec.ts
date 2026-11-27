import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useDevices } from './use-devices.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function serverAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const laptop = {
  id: 'dev-1',
  name: 'notebook',
  paired: '2026-11-20T10:00:00.000Z',
  seen: null,
};
const refused = { code: 'device-unknown', message: 'Máquina desconhecida.' };

describe('useDevices', () => {
  test('[USEDEV-BUS-U01] starts loading, with no code, then lists the paired machines once', async () => {
    const calls = serverAnswering({ 'devices:list': ok({ devices: [laptop] }) });
    const { result } = renderHook(() => useDevices());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(result.current.pairing).toBe(undefined);
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', devices: [laptop] }),
    );
    expect(calls).toStrictEqual([{ channel: 'devices:list', input: {} }]);
  });

  test('[USEDEV-BUS-U02] a failed list becomes the failed state, with the error', async () => {
    serverAnswering({ 'devices:list': fail(refused) });
    const { result } = renderHook(() => useDevices());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[USEDEV-BUS-U03] pair keeps the new code and reads the machines again; a refusal keeps the last code', async () => {
    const answers: Record<string, unknown> = {
      'devices:list': ok({ devices: [] }),
      'devices:pair': ok({ code: 'K7P2-QX', minutes: 10 }),
    };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useDevices());
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await act(() => result.current.pair())).toBe(undefined);
    expect(result.current.pairing).toStrictEqual({ code: 'K7P2-QX', minutes: 10 });
    answers['devices:pair'] = fail(refused);
    expect(await act(() => result.current.pair())).toStrictEqual(refused);
    expect(result.current.pairing).toStrictEqual({ code: 'K7P2-QX', minutes: 10 });
    expect(calls).toStrictEqual([
      { channel: 'devices:list', input: {} },
      { channel: 'devices:pair', input: {} },
      { channel: 'devices:list', input: {} },
      { channel: 'devices:pair', input: {} },
    ]);
  });

  test('[USEDEV-BUS-U04] revoke drops a machine by id and reads the list again, even when refused', async () => {
    const answers: Record<string, unknown> = {
      'devices:list': ok({ devices: [laptop] }),
      'devices:revoke': ok({ id: 'dev-1' }),
    };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useDevices());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['devices:list'] = ok({ devices: [] });
    expect(await act(() => result.current.revoke('dev-1'))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', devices: [] });
    answers['devices:revoke'] = fail(refused);
    expect(await act(() => result.current.revoke('dev-1'))).toStrictEqual(refused);
    expect(calls).toStrictEqual([
      { channel: 'devices:list', input: {} },
      { channel: 'devices:revoke', input: { id: 'dev-1' } },
      { channel: 'devices:list', input: {} },
      { channel: 'devices:revoke', input: { id: 'dev-1' } },
      { channel: 'devices:list', input: {} },
    ]);
  });
});
