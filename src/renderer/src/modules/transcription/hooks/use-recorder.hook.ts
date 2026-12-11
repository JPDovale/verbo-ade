import { useEffect, useRef, useState } from 'react';
import { encodePcm } from '../../../../../shared/kernel/pcm';
import { SAMPLE_RATE } from '../../../../../shared/schemas/transcription.schema';

/** Quantas amostras o microfone entrega de cada vez (um quarto de segundo, a 16 kHz). */
const FRAME = 4096;
/** De quanto em quanto áudio um pedaço vai ao servidor (e fica no disco), em amostras: 2 s. */
const FLUSH = SAMPLE_RATE * 2;
/** O quanto o nível do microfone é ampliado para uma voz normal encher a onda. */
const GAIN = 4;
/** Quantas amostras de agora o nível mede (64 ms, a 16 kHz). */
const WINDOW = 1024;

/** Em que pé o gravador está: parado, abrindo o microfone, gravando ou esperando o texto. */
type RecorderState =
  | { readonly step: 'idle' }
  | { readonly step: 'starting' }
  | { readonly step: 'recording' }
  | { readonly step: 'transcribing' };

/** Uma gravação no ar: o microfone, o áudio que ainda não foi e a fila dos pedaços mandados. */
interface Session {
  readonly id: string;
  readonly stream: MediaStream;
  readonly context: AudioContext;
  readonly source: MediaStreamAudioSourceNode;
  readonly processor: ScriptProcessorNode;
  /** Lê o som de agora para o nível, em paralelo ao processador (não muda o áudio enviado). */
  readonly analyser: AnalyserNode;
  /** Onde o analisador escreve as amostras de agora, a cada leitura do nível. */
  readonly samples: Float32Array<ArrayBuffer>;
  pending: Int16Array[];
  waiting: number;
  sequence: number;
  /** Os pedaços vão um depois do outro; o primeiro erro fica (e os seguintes seguem tentando). */
  sent: Promise<string | void>;
}

/** As amostras de -1 a 1 em PCM de 16 bits, na taxa do modelo (o navegador pode dar outra). */
function pcmOf(input: Float32Array, rate: number): Int16Array {
  const ratio = rate / SAMPLE_RATE;
  const length = Math.floor(input.length / ratio);
  const samples = new Int16Array(length);
  for (let index = 0; index < length; index += 1) {
    const value = Math.max(-1, Math.min(1, input[Math.floor(index * ratio)] ?? 0));
    samples[index] = Math.round(value * 32_767);
  }
  return samples;
}

/** O nível do som de 0 a 1 (a raiz da média dos quadrados, ampliada). */
function levelOf(input: Float32Array): number {
  let sum = 0;
  for (const sample of input) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / Math.max(1, input.length)) * GAIN);
}

/** O nível do som de agora numa gravação no ar, pelo analisador (0 sem gravação). */
function levelNow(session: Session | undefined): number {
  if (!session) return 0;
  session.analyser.getFloatTimeDomainData(session.samples);
  return levelOf(session.samples);
}

/** O áudio que ainda não foi, num pedaço só. */
function joined(parts: readonly Int16Array[], length: number): Int16Array {
  const samples = new Int16Array(length);
  let offset = 0;
  for (const part of parts) {
    samples.set(part, offset);
    offset += part.length;
  }
  return samples;
}

/** Manda o áudio que ainda não foi como mais um pedaço da gravação. */
function flush(session: Session): void {
  if (session.waiting === 0) return;
  const data = encodePcm(joined(session.pending, session.waiting));
  const sequence = session.sequence;
  session.pending = [];
  session.waiting = 0;
  session.sequence += 1;
  session.sent = session.sent.then(async (failed) => {
    const appended = await window.verbo.transcription.append({ id: session.id, sequence, data });
    return failed ?? (appended.ok ? undefined : appended.error.message);
  });
}

/** Solta o microfone e o áudio do navegador. */
function release(session: Session): void {
  session.processor.onaudioprocess = null;
  session.source.disconnect();
  session.processor.disconnect();
  session.analyser.disconnect();
  session.stream.getTracks().forEach((track) => track.stop());
  void session.context.close();
}

export interface Recorder {
  readonly state: RecorderState;
  /** Abre o microfone e começa uma gravação nova. */
  readonly start: () => Promise<void>;
  /** Para, manda o que faltava e espera o texto. */
  readonly stop: () => Promise<void>;
  /** O nível do som de agora, de 0 a 1 (0 sem gravação no ar): lido a cada quadro, sem re-render. */
  readonly level: () => number;
}

/**
 * O ditado: o microfone grava em 16 kHz mono e, a cada 2 s, um pedaço do áudio vai ao servidor, que o
 * guarda no disco na hora. Ao parar, o servidor transcreve a gravação inteira e o texto vai a
 * `onText`; um erro (o microfone, o modelo que falta) vai a `onFailure`. Fechar a tela no meio solta o
 * microfone: o áudio que já foi fica guardado, e a gravação aparece como interrompida em
 * Configurações → Transcrição.
 */
export function useRecorder(
  onText: (text: string) => void,
  onFailure: (message: string) => void,
): Recorder {
  const [state, setState] = useState<RecorderState>({ step: 'idle' });
  const session = useRef<Session>(undefined);
  useEffect(
    () => () => {
      if (!session.current) return;
      flush(session.current);
      release(session.current);
      session.current = undefined;
    },
    [],
  );
  const start = async (): Promise<void> => {
    if (state.step !== 'idle') return;
    setState({ step: 'starting' });
    const started = await window.verbo.transcription.start({});
    if (!started.ok) {
      setState({ step: 'idle' });
      return onFailure(started.error.message);
    }
    const stream = await navigator.mediaDevices
      .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      .catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));
    if (stream instanceof Error) {
      setState({ step: 'idle' });
      return onFailure(stream.message);
    }
    const context = new AudioContext({ sampleRate: SAMPLE_RATE });
    const source = context.createMediaStreamSource(stream);
    const processor = context.createScriptProcessor(FRAME, 1, 1);
    const analyser = context.createAnalyser();
    analyser.fftSize = WINDOW;
    const live: Session = {
      id: started.value.id,
      stream,
      context,
      source,
      processor,
      analyser,
      samples: new Float32Array(WINDOW),
      pending: [],
      waiting: 0,
      sequence: 0,
      sent: Promise.resolve(),
    };
    processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const samples = pcmOf(input, context.sampleRate);
      live.pending.push(samples);
      live.waiting += samples.length;
      if (live.waiting >= FLUSH) flush(live);
    };
    source.connect(processor);
    source.connect(analyser);
    processor.connect(context.destination);
    session.current = live;
    setState({ step: 'recording' });
  };
  const stop = async (): Promise<void> => {
    const live = session.current;
    if (!live) return;
    session.current = undefined;
    flush(live);
    release(live);
    setState({ step: 'transcribing' });
    const lost = await live.sent;
    const heard = await window.verbo.transcription.transcribe({ id: live.id });
    setState({ step: 'idle' });
    if (!heard.ok) return onFailure(heard.error.message);
    if (typeof lost === 'string') onFailure(lost);
    if (heard.value.text !== '') onText(heard.value.text);
  };
  const level = (): number => levelNow(session.current);
  return { state, start, stop, level };
}
