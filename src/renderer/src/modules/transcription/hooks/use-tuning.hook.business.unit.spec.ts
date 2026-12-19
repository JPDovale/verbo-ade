import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useTuning } from './use-tuning.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function serverAnswering(answers: Record<string, unknown>): Call[] {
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

/** Os padrões de uma máquina de 8 núcleos. */
const DEFAULTS = { chunk: 1000, threads: 4, noiseSuppression: true };

/** Os ajustes gravados nela: pedaços de 2 s, com os padrões no resto. */
const tuning = { dictation: { ...DEFAULTS, chunk: 2000 }, defaults: DEFAULTS, cores: 8 };

describe('useTuning', () => {
  test('[USETUN-BUS-U01] reads the tuning of the dictation, loading until it comes', async () => {
    const calls = serverAnswering({ 'transcription:tuning': ok(tuning) });
    const { result, unmount } = renderHook(() => useTuning());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', tuning }));
    unmount();
    expect(calls).toStrictEqual([{ channel: 'transcription:tuning', input: {} }]);
  });

  test('[USETUN-BUS-U02] is read again when the server says the transcription changed', async () => {
    const answers: Record<string, unknown> = { 'transcription:tuning': ok(tuning) };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useTuning());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', tuning }));
    const changed = { ...tuning, dictation: { ...DEFAULTS, threads: 8 } };
    answers['transcription:tuning'] = ok(changed);
    act(() => bus.emit(transcriptionEvents.changed.channel, {}));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', tuning: changed }),
    );
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'transcription:tuning',
      'transcription:tuning',
    ]);
  });

  test('[USETUN-BUS-U03] saving asks transcription:tune, gives no error and keeps what the server gave back', async () => {
    const dictation = { chunk: 500, threads: 2, noiseSuppression: false };
    const saved = { ...tuning, dictation };
    const calls = serverAnswering({
      'transcription:tuning': ok(tuning),
      'transcription:tune': ok(saved),
    });
    const { result } = renderHook(() => useTuning());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', tuning }));
    expect(await act(() => result.current.save(dictation))).toBe(null);
    expect([calls, result.current.state]).toStrictEqual([
      [
        { channel: 'transcription:tuning', input: {} },
        { channel: 'transcription:tune', input: { dictation } },
      ],
      { status: 'ready', tuning: saved },
    ]);
  });

  test('[USETUN-BUS-U04] a save that fails gives its message and keeps the tuning read', async () => {
    serverAnswering({
      'transcription:tuning': ok(tuning),
      'transcription:tune': fail({
        code: 'too-many-threads',
        message: 'Esta máquina tem 8 núcleo(s): escolha até 8 thread(s).',
      }),
    });
    const { result } = renderHook(() => useTuning());
    await waitFor(() => expect(result.current.state).toStrictEqual({ status: 'ready', tuning }));
    expect(await act(() => result.current.save({ ...DEFAULTS, threads: 9 }))).toBe(
      'Esta máquina tem 8 núcleo(s): escolha até 8 thread(s).',
    );
    expect(result.current.state).toStrictEqual({ status: 'ready', tuning });
  });

  test('[USETUN-BUS-U05] a reading that fails is the failed state, with the message', async () => {
    serverAnswering({
      'transcription:tuning': fail({
        code: 'unknown-channel',
        message: 'O servidor não conhece transcription:tuning.',
      }),
    });
    const { result } = renderHook(() => useTuning());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'failed',
        message: 'O servidor não conhece transcription:tuning.',
      }),
    );
  });
});
