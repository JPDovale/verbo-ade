import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { wavOf } from '../../../../../shared/kernel/pcm';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useRecordings } from './use-recordings.hook';

afterEach(cleanup);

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

const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 3,
  status: 'interrupted',
  text: '',
  error: null,
} as const;

describe('useRecordings', () => {
  test('[USER1-BUS-U01] lists the recordings, transcribes one again and deletes another', async () => {
    const calls = serverAnswering({
      'transcription:list': ok({ recordings: [RECORDING] }),
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: 'olá' }),
      'transcription:remove': ok({ id: 'rec-t1' }),
    });
    const { result } = renderHook(() => useRecordings());
    await waitFor(() => expect(result.current.list).toStrictEqual([RECORDING]));
    await act(() => result.current.transcribe('rec-t1'));
    await act(() => result.current.remove('rec-t1'));
    expect(calls.map((call) => [call.channel, call.input])).toStrictEqual([
      ['transcription:list', {}],
      ['transcription:transcribe', { id: 'rec-t1' }],
      ['transcription:remove', { id: 'rec-t1' }],
    ]);
  });

  test('[USER1-BUS-U02] opens the audio of a recording to listen to it', async () => {
    serverAnswering({
      'transcription:list': ok({ recordings: [RECORDING] }),
      'transcription:audio': ok({ data: wavOf(new Int16Array(4), 16_000) }),
    });
    const { result } = renderHook(() => useRecordings());
    await act(() => result.current.listen('rec-t1'));
    expect([
      result.current.playing?.id,
      result.current.playing?.source.startsWith('blob:'),
    ]).toStrictEqual(['rec-t1', true]);
  });

  test('[USER1-BUS-U03] says why an action did not go', async () => {
    serverAnswering({
      'transcription:list': ok({ recordings: [RECORDING] }),
      'transcription:transcribe': fail({ code: 'model-missing', message: 'sem modelo' }),
    });
    const { result } = renderHook(() => useRecordings());
    await act(() => result.current.transcribe('rec-t1'));
    expect(result.current.failed).toBe('sem modelo');
  });
});
