import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useHost } from './use-host.hook';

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

const closed = {
  server: { id: 'srv-1', name: 'casa', version: '0.1.0', build: 'abc' },
  protocol: 1,
  busy: false,
  network: { enabled: false, host: '127.0.0.1', port: 7420, tls: false },
};
const open = { ...closed, network: { enabled: true, host: '100.64.0.2', port: 7420, tls: false } };
const refused = { code: 'network-unavailable', message: 'Porta ocupada.' };

describe('useHost', () => {
  test('[USEHOS-BUS-U01] starts loading, then reads the status of the server once', async () => {
    const calls = serverAnswering({ 'host:status': ok(closed) });
    const { result } = renderHook(() => useHost());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', host: closed }),
    );
    expect(calls).toStrictEqual([{ channel: 'host:status', input: {} }]);
  });

  test('[USEHOS-BUS-U02] a status that fails (the server is out) becomes the failed state', async () => {
    serverAnswering({ 'host:status': fail(refused) });
    const { result } = renderHook(() => useHost());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[USEHOS-BUS-U03] network applies the access and keeps the new status; a refusal comes back and the status stays', async () => {
    const answers: Record<string, unknown> = {
      'host:status': ok(closed),
      'host:network': ok(open),
    };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useHost());
    await waitFor(() => expect(calls).toHaveLength(1));
    const access = { enabled: true, host: '100.64.0.2', port: 7420 };
    expect(await act(() => result.current.network(access))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', host: open });
    answers['host:network'] = fail(refused);
    expect(await act(() => result.current.network(access))).toStrictEqual(refused);
    expect(result.current.state).toStrictEqual({ status: 'ready', host: open });
    expect(calls).toStrictEqual([
      { channel: 'host:status', input: {} },
      { channel: 'host:network', input: access },
      { channel: 'host:network', input: access },
    ]);
  });
});
