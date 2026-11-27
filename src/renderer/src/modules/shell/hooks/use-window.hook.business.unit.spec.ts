import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useWindow } from './use-window.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const unavailable = fail({ code: 'runtime-unknown', message: 'Sem janela.' });

describe('useWindow', () => {
  test('[SHWINK-BUS-U01] starts restored, asks the window state on mount and adopts it', async () => {
    const calls = mainAnswering({ 'window:state': ok({ maximized: true }) });
    const { result } = renderHook(() => useWindow());
    expect(result.current.maximized).toBe(false);
    await waitFor(() => expect(result.current.maximized).toBe(true));
    expect(calls).toStrictEqual([{ channel: 'window:state', input: {} }]);
  });

  test('[SHWINK-BUS-U02] a failed state answer keeps the window restored', async () => {
    const calls = mainAnswering({ 'window:state': unavailable });
    const { result } = renderHook(() => useWindow());
    await act(() => Promise.resolve());
    expect(calls).toStrictEqual([{ channel: 'window:state', input: {} }]);
    expect(result.current.maximized).toBe(false);
  });

  test('[SHWINK-BUS-U03] minimize and close call their channels and leave the state alone', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: true }),
      'window:minimize': ok({ maximized: false }),
      'window:close': ok({ maximized: false }),
    });
    const { result } = renderHook(() => useWindow());
    await waitFor(() => expect(result.current.maximized).toBe(true));
    act(() => result.current.minimize());
    act(() => result.current.close());
    await act(() => Promise.resolve());
    expect(calls).toStrictEqual([
      { channel: 'window:state', input: {} },
      { channel: 'window:minimize', input: {} },
      { channel: 'window:close', input: {} },
    ]);
    expect(result.current.maximized).toBe(true);
  });

  test('[SHWINK-BUS-U04] toggling the size calls window:maximize and adopts what it answers', async () => {
    const answers: Record<string, unknown> = {
      'window:state': ok({ maximized: false }),
      'window:maximize': ok({ maximized: true }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useWindow());
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => result.current.toggleMaximize());
    await waitFor(() => expect(result.current.maximized).toBe(true));
    answers['window:maximize'] = ok({ maximized: false });
    act(() => result.current.toggleMaximize());
    await waitFor(() => expect(result.current.maximized).toBe(false));
    expect(calls).toStrictEqual([
      { channel: 'window:state', input: {} },
      { channel: 'window:maximize', input: {} },
      { channel: 'window:maximize', input: {} },
    ]);
  });

  test('[SHWINK-BUS-U05] a failed maximize keeps the size it had', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: true }),
      'window:maximize': unavailable,
    });
    const { result } = renderHook(() => useWindow());
    await waitFor(() => expect(result.current.maximized).toBe(true));
    act(() => result.current.toggleMaximize());
    await act(() => Promise.resolve());
    expect(calls).toStrictEqual([
      { channel: 'window:state', input: {} },
      { channel: 'window:maximize', input: {} },
    ]);
    expect(result.current.maximized).toBe(true);
  });
});
