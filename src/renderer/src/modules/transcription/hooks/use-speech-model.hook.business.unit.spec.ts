import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useSpeechModel } from './use-speech-model.hook';

afterEach(cleanup);

const bus = new Bus();

/** A ponte de verdade, com o servidor respondendo por canal e anotando os canais chamados. */
function serverAnswering(answers: Record<string, unknown>): string[] {
  const calls: string[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const MISSING = {
  name: 'Parakeet TDT 0.6B v3',
  status: 'missing',
  received: 0,
  total: 670_576_784,
  error: null,
} as const;
const DOWNLOADING = { ...MISSING, status: 'downloading', received: 1000 } as const;

describe('useSpeechModel', () => {
  test('[USES1-BUS-U01] reads the model, starts the download and follows it by the warnings of the server', async () => {
    const answers: Record<string, unknown> = {
      'transcription:model': ok(MISSING),
      'transcription:download': ok({ ...DOWNLOADING, received: 0 }),
    };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useSpeechModel());
    await waitFor(() => expect(result.current.model).toStrictEqual(MISSING));
    await act(() => result.current.download());
    expect(result.current.model).toStrictEqual({ ...DOWNLOADING, received: 0 });
    answers['transcription:model'] = ok(DOWNLOADING);
    act(() => bus.emit(transcriptionEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.model).toStrictEqual(DOWNLOADING));
    expect(calls).toStrictEqual([
      'transcription:model',
      'transcription:download',
      'transcription:model',
    ]);
  });

  test('[USES1-BUS-U02] says why the download was not accepted', async () => {
    serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:download': fail({ code: 'io-failed', message: 'disco cheio' }),
    });
    const { result } = renderHook(() => useSpeechModel());
    await act(() => result.current.download());
    expect(result.current.failed).toBe('disco cheio');
  });
});
