import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useRecorder } from './use-recorder.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** O texto que o servidor já ouviu de uma gravação, como ele avisa. */
function serverHeard(id: string, text: string): void {
  bus.emit(transcriptionEvents.heard.channel, { id, text });
}

/** Uma resposta do servidor que só chega quando a spec a entrega. */
function held(): { readonly answer: Promise<unknown>; readonly deliver: (value: unknown) => void } {
  const parts: { deliver: (value: unknown) => void } = { deliver: () => {} };
  const answer = new Promise<unknown>((resolve) => {
    parts.deliver = resolve;
  });
  return { answer, deliver: (value) => parts.deliver(value) };
}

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
      useRecorder({
        onText: (text) => heard.push(text),
        onFailure: (message) => failures.push(message),
      }),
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
      useRecorder({
        onText: () => {},
        onFailure: (message) => failures.push(message),
      }),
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
      useRecorder({
        onText: () => {},
        onFailure: (message) => failures.push(message),
      }),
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
      return useRecorder({
        onText: () => {},
        onFailure: () => {},
      });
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
      useRecorder({
        onText: () => {},
        onFailure: () => {},
      }),
    );
    await act(() => stopped.result.current.start());
    await act(() => stopped.result.current.stop());
    const unpluggedOnStop = audio.unplugged;
    const closed = renderHook(() =>
      useRecorder({
        onText: () => {},
        onFailure: () => {},
      }),
    );
    await act(() => closed.result.current.start());
    closed.unmount();
    expect([unpluggedOnStop, audio.unplugged, audio.stopped, audio.closed]).toStrictEqual([
      1, 2, 2, 2,
    ]);
  });

  test('[USER0-BUS-U06] gives the text heard of its own recording while it records, and nothing before nor after', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: 'olá mundo' }),
    });
    const partials: string[] = [];
    const { result } = renderHook(() =>
      useRecorder({
        onPartial: (text) => partials.push(text),
        onText: () => {},
        onFailure: () => {},
      }),
    );
    act(() => serverHeard('rec-t1', 'antes'));
    await act(() => result.current.start());
    act(() => serverHeard('rec-t1', 'olá'));
    act(() => serverHeard('rec-t2', 'de outra gravação'));
    act(() => serverHeard('rec-t1', 'olá mundo'));
    await act(() => result.current.stop());
    act(() => serverHeard('rec-t1', 'depois'));
    expect(partials).toStrictEqual(['olá', 'olá mundo']);
  });

  test('[USER0-BUS-U07] with two recorders on screen, only the one that started gets the text heard', async () => {
    browserAudio(microphone);
    serverAnswering({ 'transcription:start': ok(RECORDING) });
    const first: string[] = [];
    const second: string[] = [];
    const one = renderHook(() =>
      useRecorder({ onPartial: (text) => first.push(text), onText: () => {}, onFailure: () => {} }),
    );
    renderHook(() =>
      useRecorder({
        onPartial: (text) => second.push(text),
        onText: () => {},
        onFailure: () => {},
      }),
    );
    await act(() => one.result.current.start());
    act(() => serverHeard('rec-t1', 'olá'));
    expect([first, second]).toStrictEqual([['olá'], []]);
  });

  test('[USER0-BUS-U08] cancelling tells at once, lets go of the microphone, does not transcribe and cancels after the pieces on the way', async () => {
    browserAudio(microphone);
    const appended = held();
    const calls = serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:append': appended.answer,
      'transcription:cancel': ok({ ...RECORDING, status: 'interrupted' }),
    });
    const told: string[] = [];
    const { result } = renderHook(() =>
      useRecorder({
        onStart: () => told.push('start'),
        onPartial: (text) => told.push(text),
        onText: (text) => told.push(`text ${text}`),
        onCancel: () => told.push('cancel'),
        onFailure: (message) => told.push(message),
      }),
    );
    await act(() => result.current.start());
    act(() => audio.processors[0]?.onaudioprocess?.(frame(4096, 0.5)));
    const cancelling = { done: Promise.resolve() };
    act(() => {
      cancelling.done = result.current.cancel();
    });
    await waitFor(() =>
      expect(calls.map((call) => call.channel)).toStrictEqual([
        'transcription:start',
        'transcription:append',
      ]),
    );
    const during = [
      result.current.state,
      [...told],
      audio.stopped,
      calls.map((call) => call.channel),
    ];
    act(() => serverHeard('rec-t1', 'tarde'));
    await act(async () => {
      appended.deliver(ok({ ...RECORDING, seconds: 0.256 }));
      await cancelling.done;
    });
    expect(during).toStrictEqual([
      { step: 'idle' },
      ['start', 'cancel'],
      1,
      ['transcription:start', 'transcription:append'],
    ]);
    expect([calls.map((call) => call.channel), calls.at(-1)?.input, told]).toStrictEqual([
      ['transcription:start', 'transcription:append', 'transcription:cancel'],
      { id: 'rec-t1' },
      ['start', 'cancel'],
    ]);
  });

  test('[USER0-BUS-U09] a server that does not know how to cancel is not a failure', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:cancel': fail({
        code: 'unknown-channel',
        message: 'O servidor não atende transcription:cancel.',
      }),
    });
    const told: string[] = [];
    const { result } = renderHook(() =>
      useRecorder({
        onText: () => {},
        onCancel: () => told.push('cancel'),
        onFailure: (message) => told.push(message),
      }),
    );
    await act(() => result.current.start());
    await act(() => result.current.cancel());
    expect([result.current.state, told]).toStrictEqual([{ step: 'idle' }, ['cancel']]);
  });

  test('[USER0-BUS-U10] any other failure of cancelling says why, with the dictation already cancelled', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:cancel': fail({ code: 'io-failed', message: 'disco cheio' }),
    });
    const told: string[] = [];
    const { result } = renderHook(() =>
      useRecorder({
        onText: () => {},
        onCancel: () => told.push('cancel'),
        onFailure: (message) => told.push(message),
      }),
    );
    await act(() => result.current.start());
    await act(() => result.current.cancel());
    expect([result.current.state, told]).toStrictEqual([
      { step: 'idle' },
      ['cancel', 'disco cheio'],
    ]);
  });

  test('[USER0-BUS-U11] a final text that is empty still comes, to end the dictation', async () => {
    browserAudio(microphone);
    serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: '' }),
    });
    const texts: string[] = [];
    const { result } = renderHook(() =>
      useRecorder({ onText: (text) => texts.push(text), onFailure: () => {} }),
    );
    await act(() => result.current.start());
    await act(() => result.current.stop());
    expect(texts).toStrictEqual(['']);
  });

  test('[USER0-BUS-U12] closing the screen while recording cancels the recording after the pieces, telling nothing', async () => {
    browserAudio(microphone);
    const calls = serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:append': ok({ ...RECORDING, seconds: 0.256 }),
      'transcription:cancel': ok({ ...RECORDING, status: 'interrupted' }),
    });
    const told: string[] = [];
    const { result, unmount } = renderHook(() =>
      useRecorder({
        onPartial: (text) => told.push(text),
        onText: (text) => told.push(text),
        onCancel: () => told.push('cancel'),
        onFailure: (message) => told.push(message),
      }),
    );
    await act(() => result.current.start());
    act(() => audio.processors[0]?.onaudioprocess?.(frame(4096, 0.5)));
    unmount();
    serverHeard('rec-t1', 'tarde');
    await waitFor(() => expect(calls.at(-1)?.channel).toBe('transcription:cancel'));
    expect([
      calls.map((call) => call.channel),
      calls.at(-1)?.input,
      told,
      audio.stopped,
    ]).toStrictEqual([
      ['transcription:start', 'transcription:append', 'transcription:cancel'],
      { id: 'rec-t1' },
      [],
      1,
    ]);
  });

  test('[USER0-BUS-U13] closing the screen while transcribing cancels nothing and tells nothing', async () => {
    browserAudio(microphone);
    const transcribed = held();
    const calls = serverAnswering({
      'transcription:start': ok(RECORDING),
      'transcription:transcribe': transcribed.answer,
    });
    const told: string[] = [];
    const { result, unmount } = renderHook(() =>
      useRecorder({
        onText: (text) => told.push(text),
        onCancel: () => told.push('cancel'),
        onFailure: (message) => told.push(message),
      }),
    );
    await act(() => result.current.start());
    const stopping = { done: Promise.resolve() };
    act(() => {
      stopping.done = result.current.stop();
    });
    await waitFor(() => expect(calls.at(-1)?.channel).toBe('transcription:transcribe'));
    unmount();
    transcribed.deliver(ok({ ...RECORDING, status: 'transcribed', text: 'olá' }));
    await stopping.done;
    expect([calls.map((call) => call.channel), told]).toStrictEqual([
      ['transcription:start', 'transcription:transcribe'],
      [],
    ]);
  });

  test('[USER0-BUS-U14] the start is told before the microphone opens, and a microphone that fails says why', async () => {
    browserAudio(() => Promise.reject(new Error('Permission denied')));
    serverAnswering({ 'transcription:start': ok(RECORDING) });
    const told: string[] = [];
    const { result } = renderHook(() =>
      useRecorder({
        onStart: () => told.push('start'),
        onText: () => {},
        onFailure: (message) => told.push(message),
      }),
    );
    await act(() => result.current.start());
    expect([result.current.state, told]).toStrictEqual([
      { step: 'idle' },
      ['start', 'Permission denied'],
    ]);
  });
});
