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

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada pedido (canal, entrada). */
function serverAnswering(answers: Record<string, unknown>): [string, unknown][] {
  const calls: [string, unknown][] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push([channel, input]);
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const MISSING = {
  id: 'parakeet-tdt-0.6b-v3',
  name: 'Parakeet TDT 0.6B v3',
  status: 'missing',
  received: 0,
  total: 670_576_784,
  error: null,
} as const;
const DOWNLOADING = { ...MISSING, status: 'downloading', received: 1000 } as const;
const WHISPER = {
  id: 'whisper-large-v3-turbo',
  name: 'Whisper large-v3-turbo',
  status: 'ready',
  received: 1_036_613_791,
  total: 1_036_613_791,
  error: null,
} as const;
const LIST = { selected: 'parakeet-tdt-0.6b-v3', models: [MISSING, WHISPER] } as const;

describe('useSpeechModel', () => {
  test('[USES1-BUS-U01] reads the model, starts the download and follows it by the warnings of the server', async () => {
    const answers: Record<string, unknown> = {
      'transcription:model': ok(MISSING),
      'transcription:download': ok({ ...DOWNLOADING, received: 0 }),
    };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useSpeechModel());
    await waitFor(() => expect(result.current.model).toStrictEqual(MISSING));
    await act(() => result.current.download('parakeet-tdt-0.6b-v3'));
    expect(result.current.model).toStrictEqual({ ...DOWNLOADING, received: 0 });
    answers['transcription:model'] = ok(DOWNLOADING);
    act(() => bus.emit(transcriptionEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.model).toStrictEqual(DOWNLOADING));
    expect(calls).toStrictEqual([
      ['transcription:model', {}],
      ['transcription:download', { model: 'parakeet-tdt-0.6b-v3' }],
      ['transcription:model', {}],
    ]);
  });

  test('[USES1-BUS-U02] says why the download was not accepted', async () => {
    serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:download': fail({ code: 'io-failed', message: 'disco cheio' }),
    });
    const { result } = renderHook(() => useSpeechModel());
    await act(() => result.current.download('parakeet-tdt-0.6b-v3'));
    expect(result.current.refused).toStrictEqual({
      model: 'parakeet-tdt-0.6b-v3',
      message: 'disco cheio',
    });
  });

  test('[USES1-BUS-U03] with the catalog, reads the models and the chosen one, and chooses another', async () => {
    const answers: Record<string, unknown> = {
      'transcription:model': ok(MISSING),
      'transcription:models': ok(LIST),
      'transcription:select': ok({ ...LIST, selected: 'whisper-large-v3-turbo' }),
    };
    const calls = serverAnswering(answers);
    const { result } = renderHook(() => useSpeechModel(true));
    await waitFor(() => expect(result.current.models).toStrictEqual([MISSING, WHISPER]));
    const before = [result.current.selected, result.current.model];
    await act(() => result.current.select('whisper-large-v3-turbo'));
    expect([before, result.current.selected, result.current.model, calls]).toStrictEqual([
      ['parakeet-tdt-0.6b-v3', MISSING],
      'whisper-large-v3-turbo',
      WHISPER,
      [
        ['transcription:model', {}],
        ['transcription:models', {}],
        ['transcription:select', { model: 'whisper-large-v3-turbo' }],
      ],
    ]);
  });

  test('[USES1-BUS-U04] downloads and removes each model by its id, each in its place in the list', async () => {
    const calls = serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:models': ok(LIST),
      'transcription:download': ok({ ...MISSING, status: 'downloading' }),
      'transcription:erase': ok({ ...WHISPER, status: 'missing', received: 0 }),
    });
    const { result } = renderHook(() => useSpeechModel(true));
    await waitFor(() => expect(result.current.models).toStrictEqual([MISSING, WHISPER]));
    await act(() => result.current.download('parakeet-tdt-0.6b-v3'));
    await act(() => result.current.erase('whisper-large-v3-turbo'));
    expect([result.current.models, result.current.model, calls.slice(2)]).toStrictEqual([
      [
        { ...MISSING, status: 'downloading' },
        { ...WHISPER, status: 'missing', received: 0 },
      ],
      { ...MISSING, status: 'downloading' },
      [
        ['transcription:download', { model: 'parakeet-tdt-0.6b-v3' }],
        ['transcription:erase', { model: 'whisper-large-v3-turbo' }],
      ],
    ]);
  });

  test('[USES1-BUS-U05] says why a removal was not accepted, and why the list did not come', async () => {
    serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:models': fail({
        code: 'unknown-channel',
        message: 'O servidor não conhece transcription:models.',
      }),
      'transcription:erase': fail({ code: 'busy', message: 'Esse modelo está baixando.' }),
    });
    const { result } = renderHook(() => useSpeechModel(true));
    await waitFor(() =>
      expect(result.current.failed).toBe('O servidor não conhece transcription:models.'),
    );
    const listed = [result.current.models, result.current.selected];
    await act(() => result.current.erase('whisper-large-v3-turbo'));
    expect([listed, result.current.refused, result.current.failed]).toStrictEqual([
      [undefined, undefined],
      { model: 'whisper-large-v3-turbo', message: 'Esse modelo está baixando.' },
      'O servidor não conhece transcription:models.',
    ]);
  });

  test('[USES1-BUS-U06] reads the models again at each warning of the server', async () => {
    const answers: Record<string, unknown> = {
      'transcription:model': ok(MISSING),
      'transcription:models': ok(LIST),
    };
    serverAnswering(answers);
    const { result } = renderHook(() => useSpeechModel(true));
    await waitFor(() => expect(result.current.selected).toBe('parakeet-tdt-0.6b-v3'));
    answers['transcription:models'] = ok({ ...LIST, selected: 'whisper-large-v3-turbo' });
    answers['transcription:model'] = ok(WHISPER);
    act(() => bus.emit(transcriptionEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.selected).toBe('whisper-large-v3-turbo'));
    expect(result.current.model).toStrictEqual(WHISPER);
  });
});
