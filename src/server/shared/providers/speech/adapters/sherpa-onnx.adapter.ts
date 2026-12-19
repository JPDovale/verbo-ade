import { existsSync } from 'node:fs';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SpeechProvider, type SpeechFiles } from '../speech.provider';

/** O que o sherpa-onnx dá de um áudio ouvido. */
interface Heard {
  readonly text: string;
}

interface Stream {
  acceptWaveform(wave: { samples: Float32Array; sampleRate: number }): void;
}

interface Recognizer {
  createStream(): Stream;
  decodeAsync(stream: Stream): Promise<unknown>;
}

interface Sherpa {
  readonly OfflineRecognizer: { createAsync(config: object): Promise<Recognizer> };
}

/** Quanto o modelo fica carregado sem uso antes de sair da memória (ele ocupa quase 1 GB). */
const IDLE_MS = 3 * 60_000;

function isSherpa(value: unknown): value is Sherpa {
  if (typeof value !== 'object' || value === null || !('OfflineRecognizer' in value)) return false;
  const recognizer: unknown = value.OfflineRecognizer;
  return (
    typeof recognizer === 'function' &&
    'createAsync' in recognizer &&
    typeof recognizer.createAsync === 'function'
  );
}

function isHeard(value: unknown): value is Heard {
  return (
    typeof value === 'object' && value !== null && 'text' in value && typeof value.text === 'string'
  );
}

/** As amostras de 16 bits como o modelo as ouve: números de -1 a 1. */
function floats(segment: Int16Array): Float32Array {
  const samples = new Float32Array(segment.length);
  segment.forEach((sample, index) => {
    samples[index] = sample / 32_768;
  });
  return samples;
}

function failure(error: unknown): AppError {
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'speech-failed', message: `O modelo de fala não conseguiu ouvir: ${message}` };
}

/** Os caminhos dos arquivos do modelo (sem a família). */
function pathsOf(files: SpeechFiles): readonly string[] {
  const { family: _family, ...paths } = files;
  return Object.values(paths);
}

/** O arquivo do modelo que falta na pasta, se falta algum. */
function missingOf(files: SpeechFiles): AppError | undefined {
  const missing = pathsOf(files).find((path) => !existsSync(path));
  return missing === undefined
    ? undefined
    : { code: 'model-missing', message: `Falta um arquivo do modelo: ${missing}` };
}

/** O modelo de um transdutor da NeMo (o Parakeet), que ouve 80 bandas. */
function transducerOf(files: Extract<SpeechFiles, { family: 'transducer' }>) {
  return {
    featureDim: 80,
    model: {
      transducer: { encoder: files.encoder, decoder: files.decoder, joiner: files.joiner },
      modelType: 'nemo_transducer',
    },
  };
}

/**
 * O modelo de um Whisper multilíngue: o large-v3 ouve 128 bandas (o addon as lê do próprio modelo).
 * A língua é fixa em português, sem a detecção automática, que decide trecho a trecho e erra nas
 * prévias curtas e nos trechos cheios de termos em inglês; o preenchimento do fim é o do addon.
 */
function whisperOf(files: Extract<SpeechFiles, { family: 'whisper' }>) {
  return {
    featureDim: 128,
    model: {
      whisper: {
        encoder: files.encoder,
        decoder: files.decoder,
        language: 'pt',
        task: 'transcribe',
        tailPaddings: -1,
      },
    },
  };
}

/**
 * O modelo de fala pelo sherpa-onnx (o ONNX Runtime, na CPU): um transdutor da NeMo como o Parakeet,
 * ou um Whisper. O addon nativo (`native`, que a montagem carrega) só é pedido no primeiro uso, e o
 * modelo fica na memória enquanto é usado (um só: pedir outro solta o anterior): sai 3 minutos depois do último `load` ou do fim da última transcrição,
 * nunca com uma transcrição em andamento ou na fila. As transcrições correm numa fila só, uma depois
 * da outra (com um só reconhecedor e o mesmo teto de núcleos), e cada uma ouve os trechos um de cada
 * vez, fora do laço de eventos do servidor.
 */
export class SherpaOnnxAdapter extends SpeechProvider {
  private loaded: { readonly key: string; readonly recognizer: Promise<Recognizer> } | undefined;
  private idle: ReturnType<typeof setTimeout> | undefined;
  /** O fim da última transcrição da fila: a próxima só começa depois dele. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Quantas transcrições estão em andamento ou na fila (com alguma, o modelo não sai). */
  private pending = 0;

  /**
   * `threads` diz quantas threads da CPU o modelo usa, lido a cada pedido: um número novo carrega
   * outro reconhecedor no próximo `load` ou na próxima transcrição (as que já ouvem terminam com o
   * de antes, que sai da memória com elas).
   */
  constructor(
    private readonly threads: () => number,
    private readonly native: () => unknown,
  ) {
    super();
  }

  override async load(files: SpeechFiles, rate: number): Promise<Result<SpeechFiles, AppError>> {
    const missing = missingOf(files);
    if (missing !== undefined) return fail(missing);
    clearTimeout(this.idle);
    try {
      await this.recognizer(files, rate);
      return ok(files);
    } catch (error) {
      this.loaded = undefined;
      return fail(failure(error));
    } finally {
      this.rest();
    }
  }

  override async transcribe(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>> {
    const missing = missingOf(files);
    if (missing !== undefined) return fail(missing);
    this.pending += 1;
    clearTimeout(this.idle);
    const turn = this.queue.then(() => this.decode(files, segments, rate));
    this.queue = turn;
    const heard = await turn;
    this.pending -= 1;
    this.rest();
    return heard;
  }

  /** Ouve os trechos, um de cada vez: a vez desta transcrição na fila já chegou. */
  private async decode(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>> {
    try {
      const recognizer = await this.recognizer(files, rate);
      const heard: string[] = [];
      for (const segment of segments) {
        const stream = recognizer.createStream();
        stream.acceptWaveform({ samples: floats(segment), sampleRate: rate });
        const result = await recognizer.decodeAsync(stream);
        if (isHeard(result) && result.text.trim() !== '') heard.push(result.text.trim());
      }
      return ok(heard.join(' '));
    } catch (error) {
      this.loaded = undefined;
      return fail(failure(error));
    }
  }

  /** Marca a saída do modelo para daqui a 3 minutos, se nenhuma transcrição anda nem espera. */
  private rest(): void {
    clearTimeout(this.idle);
    if (this.pending > 0) return;
    this.idle = setTimeout(() => {
      this.loaded = undefined;
    }, IDLE_MS);
    this.idle.unref();
  }

  /**
   * O reconhecedor do modelo com as threads de agora, carregado uma vez (dois pedidos ao mesmo tempo
   * esperam o mesmo). Um só fica na memória: outro modelo, ou o mesmo com outro número de threads,
   * solta o anterior antes de carregar o novo (a transcrição em andamento termina com o dela).
   */
  private recognizer(files: SpeechFiles, rate: number): Promise<Recognizer> {
    const threads = this.threads();
    const key = [...pathsOf(files), String(threads)].join('\n');
    if (this.loaded?.key === key) return this.loaded.recognizer;
    this.loaded = undefined;
    const sherpa = this.native();
    if (!isSherpa(sherpa)) return Promise.reject(new Error('o sherpa-onnx não carregou.'));
    const family = files.family === 'whisper' ? whisperOf(files) : transducerOf(files);
    const recognizer = sherpa.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: rate, featureDim: family.featureDim },
      modelConfig: {
        ...family.model,
        tokens: files.tokens,
        numThreads: threads,
        provider: 'cpu',
        debug: 0,
      },
      decodingMethod: 'greedy_search',
    });
    this.loaded = { key, recognizer };
    return recognizer;
  }
}
