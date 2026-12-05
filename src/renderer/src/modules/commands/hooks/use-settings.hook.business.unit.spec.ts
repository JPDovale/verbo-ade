import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useSettings } from './use-settings.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';

describe('useSettings', () => {
  test('[CMUSST-BUS-U01] reads the queue of the project and saves a new one, which is what it shows then', async () => {
    const saved = { concurrency: 2, queued: ['vitest'] };
    const calls = mainAnswering({
      'commands:settings': ok({ concurrency: 1, queued: [] }),
      'commands:save': ok(saved),
    });
    const { result, unmount } = renderHook(() => useSettings(shop));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        queue: { concurrency: 1, queued: [] },
      }),
    );
    let error: string | null = 'não gravou';
    await act(async () => {
      error = await result.current.save(saved);
    });
    expect([error, result.current.state]).toStrictEqual([null, { status: 'ready', queue: saved }]);
    unmount();
    expect(calls).toStrictEqual([
      { channel: 'commands:settings', input: { project: shop } },
      { channel: 'commands:save', input: { project: shop, ...saved } },
    ]);
  });

  test('[CMUSST-BUS-U02] a queue that cannot be read says why; a save that fails gives its error and keeps what was there', async () => {
    mainAnswering({
      'commands:settings': fail({ code: 'invalid-commands', message: 'arquivo quebrado' }),
      'commands:save': fail({ code: 'io-failed', message: 'disco cheio' }),
    });
    const { result, unmount } = renderHook(() => useSettings(shop));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', message: 'arquivo quebrado' }),
    );
    let error: string | null = null;
    await act(async () => {
      error = await result.current.save({ concurrency: 1, queued: [] });
    });
    expect([error, result.current.state]).toStrictEqual([
      'disco cheio',
      { status: 'failed', message: 'arquivo quebrado' },
    ]);
    unmount();
  });
});
