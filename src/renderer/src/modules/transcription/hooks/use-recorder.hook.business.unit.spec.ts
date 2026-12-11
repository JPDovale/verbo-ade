import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useRecorder } from './use-recorder.hook';

afterEach(cleanup);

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

interface Frame {
  readonly inputBuffer: { getChannelData: () => Float32Array };
}

/**
 * O que o áudio do navegador fez: os nós ligados, o microfone solto e o contexto fechado. O som de
 * agora é a amostra que o analisador entrega, e cada analisador desligado conta.
 */
const audio: {
  processors: FakeProcessor[];
  stopped: number;
  closed: number;
  sound: number;
  unplugged: number;
} = {
  processors: [],
  stopped: 0,
  closed: 0,
  sound: 0,
  unplugged: 0,
};

class FakeNode {
  connect(): void {}
  disconnect(): void {}
}

class FakeProcessor extends FakeNode {
  onaudioprocess: ((frame: Frame) => void) | null = null;
}

/** Um analisador que escreve, em cada amostra de agora, o som que a spec deu. */
class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  getFloatTimeDomainData(samples: Float32Array): void {
    samples.fill(audio.sound);
  }
  override disconnect(): void {
    audio.unplugged += 1;
  }
}

/** Um contexto de áudio na taxa pedida, que entrega o processador à spec. */
class FakeContext {
  readonly sampleRate = 16_000;
  readonly destination = new FakeNode();
  createMediaStreamSource(): FakeNode {
    return new FakeNode();
  }
  createScriptProcessor(): FakeProcessor {
    const processor = new FakeProcessor();
    audio.processors.push(processor);
    return processor;
  }
  createAnalyser(): FakeAnalyser {
    return new FakeAnalyser();
  }
  close(): Promise<void> {
    audio.closed += 1;
    return Promise.resolve();
  }
}

/** O áudio do navegador, com o microfone respondendo como a spec diz. */
function browserAudio(getUserMedia: () => Promise<unknown>): void {
  audio.processors = [];
  audio.stopped = 0;
  audio.closed = 0;
  audio.sound = 0;
  audio.unplugged = 0;
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeContext });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
}

/** Um microfone que abre: soltar a faixa dele conta. */
function microphone(): Promise<unknown> {
  return Promise.resolve({ getTracks: () => [{ stop: () => (audio.stopped += 1) }] });
}

/** Um quadro do microfone com tantas amostras, todas no valor dado. */
function frame(samples: number, value: number): Frame {
  return { inputBuffer: { getChannelData: () => new Float32Array(samples).fill(value) } };
}

const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 0,
  status: 'recording',
  text: '',
  error: null,
} as const;

describe('useRecorder', () => {
  test('[USER0-BUS-U01] records, sends the audio in pieces of 2 s and gives the text when it stops', async () => {
    browserAudio(microphone);
    const calls = serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:append': ok({ ...RECORDING, seconds: 2 }),
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: 'olá, mundo' }),
    });
    const heard: string[] = [];
    const failures: string[] = [];
    const { result } = renderHook(() =>
      useRecorder(
        (text) => heard.push(text),
        (message) => failures.push(message),
      ),
    );
    await act(() => result.current.start());
    act(() => audio.processors[0]?.onaudioprocess?.(frame(32_000, 0)));
    act(() => audio.processors[0]?.onaudioprocess?.(frame(8000, 0.5)));
    expect(result.current.state).toStrictEqual({ step: 'recording' });
    await act(() => result.current.stop());
    expect([result.current.state, heard, failures, audio.stopped, audio.closed]).toStrictEqual([
      { step: 'idle' },
      ['olá, mundo'],
      [],
      1,
      1,
    ]);
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'transcription:start',
      'transcription:append',
      'transcription:append',
      'transcription:transcribe',
    ]);
    expect(calls[2]?.input).toStrictEqual({
      id: 'rec-t1',
      sequence: 1,
      data: btoa('\x00\x40'.repeat(8000)),
    });
  });

  test('[USER0-BUS-U02] says why the microphone did not open, and stays stopped', async () => {
    browserAudio(() => Promise.reject(new Error('Permission denied')));
    serverAnswering({ 'transcription:start': ok(RECORDING) });
    const failures: string[] = [];
    const { result } = renderHook(() =>
      useRecorder(
        () => {},
        (message) => failures.push(message),
      ),
    );
    await act(() => result.current.start());
    expect([result.current.state, failures]).toStrictEqual([
      { step: 'idle' },
      ['Permission denied'],
    ]);
  });

  test('[USER0-BUS-U03] a transcription that fails says why, and the recording stays saved', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:transcribe': fail({ code: 'model-missing', message: 'sem modelo' }),
    });
    const failures: string[] = [];
    const { result } = renderHook(() =>
      useRecorder(
        () => {},
        (message) => failures.push(message),
      ),
    );
    await act(() => result.current.start());
    await act(() => result.current.stop());
    expect([result.current.state, failures]).toStrictEqual([{ step: 'idle' }, ['sem modelo']]);
  });

  test('[USER0-BUS-U04] the level is the sound of now (the root of the mean of the squares, times 4, up to 1), read without rendering again', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:append': ok({ ...RECORDING, seconds: 2 }),
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: '' }),
    });
    const renders: string[] = [];
    const { result } = renderHook(() => {
      renders.push('render');
      return useRecorder(
        () => {},
        () => {},
      );
    });
    const before = result.current.level();
    await act(() => result.current.start());
    const started = renders.length;
    audio.sound = -0.125;
    act(() => audio.processors[0]?.onaudioprocess?.(frame(4096, -0.125)));
    const speaking = [result.current.level(), result.current.level(), result.current.level()];
    audio.sound = 0.5;
    act(() => audio.processors[0]?.onaudioprocess?.(frame(32_000, 0.5)));
    const loud = result.current.level();
    audio.sound = 0;
    act(() => audio.processors[0]?.onaudioprocess?.(frame(4096, 0)));
    const silent = result.current.level();
    expect([before, speaking, loud, silent, renders.length - started]).toStrictEqual([
      0,
      [0.5, 0.5, 0.5],
      1,
      0,
      0,
    ]);
    await act(() => result.current.stop());
    expect(result.current.level()).toBe(0);
  });

  test('[USER0-BUS-U05] what reads the level is unplugged when it stops and when the screen closes in the middle', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: '' }),
    });
    const stopped = renderHook(() =>
      useRecorder(
        () => {},
        () => {},
      ),
    );
    await act(() => stopped.result.current.start());
    await act(() => stopped.result.current.stop());
    const unpluggedOnStop = audio.unplugged;
    const closed = renderHook(() =>
      useRecorder(
        () => {},
        () => {},
      ),
    );
    await act(() => closed.result.current.start());
    closed.unmount();
    expect([unpluggedOnStop, audio.unplugged, audio.stopped, audio.closed]).toStrictEqual([
      1, 2, 2, 2,
    ]);
  });
});
