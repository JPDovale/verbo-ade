import { useEffect, useRef, useState } from 'react';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../../shared/kernel/error';
import { encodePcm } from '../../../../../shared/kernel/pcm';
import type { Result } from '../../../../../shared/kernel/result';
import {
  DICTATION_DEFAULTS,
  SAMPLE_RATE,
  type Dictation,
  type Recording,
} from '../../../../../shared/schemas/transcription.schema';

/** Quantas amostras o microfone entrega de cada vez (um quarto de segundo, a 16 kHz). */
const FRAME = 4096;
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
  /** De quanto em quanto áudio um pedaço vai ao servidor (e fica no disco), em amostras. */
  readonly flush: number;
  pending: Int16Array[];
  waiting: number;
  sequence: number;
  /** Os pedaços vão um depois do outro; o primeiro erro fica (e os seguintes seguem tentando). */
  sent: Promise<string | void>;
  /** Deixa de ouvir o texto que o servidor já ouviu desta gravação. */
  readonly off: () => void;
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

/** Solta o microfone e o áudio do navegador, e deixa de ouvir o texto parcial. */
function release(session: Session): void {
  session.off();
  session.processor.onaudioprocess = null;
  session.source.disconnect();
  session.processor.disconnect();
  session.analyser.disconnect();
  session.stream.getTracks().forEach((track) => track.stop());
  void session.context.close();
}

/** O que o gravador avisa a quem dita. */
export interface Dictating {
  /** O ditado começou (antes de abrir o microfone): o que vem depois é dele. */
  readonly onStart?: (() => void) | undefined;
  /** Todo o texto que o servidor já ouviu da gravação, enquanto ela grava (provisório). */
  readonly onPartial?: ((text: string) => void) | undefined;
  /** O texto final, ao parar (vazio, se não se ouviu nada). */
  readonly onText: (text: string) => void;
  /** O ditado foi cancelado: nada de texto. */
  readonly onCancel?: (() => void) | undefined;
  /** O ditado parou por um erro (o microfone, o modelo que falta, a transcrição). */
  readonly onFailure: (message: string) => void;
}

export interface Recorder {
  readonly state: RecorderState;
  /** Abre o microfone e começa uma gravação nova. */
  readonly start: () => Promise<void>;
  /** Para, manda o que faltava e espera o texto. */
  readonly stop: () => Promise<void>;
  /**
   * Para sem transcrever: avisa na hora e, depois de mandar o que faltava, guarda a gravação como
   * interrompida no servidor.
   */
  readonly cancel: () => Promise<void>;
  /** O nível do som de agora, de 0 a 1 (0 sem gravação no ar): lido a cada quadro, sem re-render. */
  readonly level: () => number;
}

/** Os ajustes do ditado que o gravador usa: os do servidor, ou os padrões se não deu para ler. */
type Tune = Pick<Dictation, 'chunk' | 'noiseSuppression'>;

/**
 * Lê os ajustes do ditado; uma leitura que falha (um servidor de antes deles) dá os padrões, sem
 * erro: o ditado começa do mesmo jeito.
 */
function tuneOf(): Promise<Tune> {
  return window.verbo.transcription
    .tuning({})
    .then((read) => (read.ok ? read.value.dictation : DICTATION_DEFAULTS))
    .catch(() => DICTATION_DEFAULTS);
}

/** Abre o microfone em mono, sem eco e com o ruído como os ajustes dizem (ou o erro de abrir). */
function microphone(noiseSuppression: boolean): Promise<MediaStream | Error> {
  return navigator.mediaDevices
    .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression } })
    .catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));
}

/**
 * Liga o microfone aberto à gravação: cada pedaço do tamanho dos ajustes (`chunk`, em ms) vai ao
 * servidor, e o texto que ele já ouviu dela vai a `onHeard` (até o microfone ser solto).
 */
function sessionOf(
  id: string,
  stream: MediaStream,
  chunk: number,
  onHeard: ((text: string) => void) | undefined,
): Session {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(FRAME, 1, 1);
  const analyser = context.createAnalyser();
  analyser.fftSize = WINDOW;
  const live: Session = {
    id,
    stream,
    context,
    source,
    processor,
    analyser,
    samples: new Float32Array(WINDOW),
    flush: (SAMPLE_RATE * chunk) / 1000,
    pending: [],
    waiting: 0,
    sequence: 0,
    sent: Promise.resolve(),
    off: window.verbo.on(transcriptionEvents.heard.channel, (data) => {
      if (data.id === id) onHeard?.(data.text);
    }),
  };
  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    const samples = pcmOf(input, context.sampleRate);
    live.pending.push(samples);
    live.waiting += samples.length;
    if (live.waiting >= live.flush) flush(live);
  };
  source.connect(processor);
  source.connect(analyser);
  processor.connect(context.destination);
  return live;
}

/** Manda o que faltava, solta o microfone e, depois dos pedaços, guarda a gravação como interrompida. */
async function abandon(session: Session): Promise<Result<Recording, AppError>> {
  flush(session);
  release(session);
  await session.sent;
  return window.verbo.transcription.cancel({ id: session.id });
}

/**
 * O ditado: o microfone grava em 16 kHz mono e, a cada pedaço do tamanho escolhido nos ajustes do
 * ditado (lidos a cada ditado que começa; 1 s se não deu para ler), o áudio vai ao servidor, que o
 * guarda no disco na hora. Enquanto grava, o texto que o servidor já ouviu desta gravação vai a
 * `onPartial`. Ao parar, o servidor transcreve a gravação inteira e o texto vai a `onText`; um erro
 * (o microfone, o modelo que falta) vai a `onFailure`. Cancelar avisa `onCancel` na hora e guarda a
 * gravação como interrompida, com o áudio; fechar a tela no meio da gravação também. As duas aparecem
 * em Configurações → Transcrição. Desmontado, o gravador não avisa mais nada.
 */
export function useRecorder({
  onStart,
  onPartial,
  onText,
  onCancel,
  onFailure,
}: Dictating): Recorder {
  const [state, setState] = useState<RecorderState>({ step: 'idle' });
  const session = useRef<Session>(undefined);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const live = session.current;
      if (!live) return;
      session.current = undefined;
      void abandon(live);
    };
  }, []);
  const start = async (): Promise<void> => {
    if (state.step !== 'idle') return;
    onStart?.();
    setState({ step: 'starting' });
    const tuned = tuneOf();
    const started = await window.verbo.transcription.start({});
    if (!started.ok) {
      setState({ step: 'idle' });
      if (mounted.current) onFailure(started.error.message);
      return;
    }
    const tune = await tuned;
    const stream = await microphone(tune.noiseSuppression);
    if (!mounted.current) {
      if (!(stream instanceof Error)) stream.getTracks().forEach((track) => track.stop());
      void window.verbo.transcription.cancel({ id: started.value.id });
      return;
    }
    if (stream instanceof Error) {
      setState({ step: 'idle' });
      return onFailure(stream.message);
    }
    session.current = sessionOf(started.value.id, stream, tune.chunk, onPartial);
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
    if (!mounted.current) return;
    setState({ step: 'idle' });
    if (!heard.ok) return onFailure(heard.error.message);
    onText(heard.value.text);
    if (typeof lost === 'string') onFailure(lost);
  };
  const cancel = async (): Promise<void> => {
    const live = session.current;
    if (!live) return;
    session.current = undefined;
    setState({ step: 'idle' });
    onCancel?.();
    const cancelled = await abandon(live);
    // Um servidor de antes desta operação não a conhece: a gravação fica no ar até a próxima começar.
    if (!mounted.current || cancelled.ok || cancelled.error.code === 'unknown-channel') return;
    onFailure(cancelled.error.message);
  };
  const level = (): number => levelNow(session.current);
  return { state, start, stop, cancel, level };
}
