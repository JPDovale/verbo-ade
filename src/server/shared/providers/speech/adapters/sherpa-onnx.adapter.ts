import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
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

/**
 * O modelo de fala pelo sherpa-onnx (o ONNX Runtime, na CPU), um transdutor da NeMo como o Parakeet.
 * O addon nativo só é carregado na primeira transcrição, e o modelo fica na memória enquanto é usado:
 * depois de alguns minutos parado, ele sai. Os trechos são ouvidos um de cada vez, fora do laço de
 * eventos do servidor.
 */
export class SherpaOnnxAdapter extends SpeechProvider {
  private loaded: { readonly key: string; readonly recognizer: Promise<Recognizer> } | undefined;
  private idle: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly threads: number) {
    super();
  }

  override async transcribe(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>> {
    const missing = Object.values(files).find((path) => !existsSync(path));
    if (missing !== undefined)
      return fail({ code: 'model-missing', message: `Falta um arquivo do modelo: ${missing}` });
    clearTimeout(this.idle);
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
    } finally {
      this.idle = setTimeout(() => {
        this.loaded = undefined;
      }, IDLE_MS);
      this.idle.unref();
    }
  }

  /** O reconhecedor do modelo, carregado uma vez (dois pedidos ao mesmo tempo esperam o mesmo). */
  private recognizer(files: SpeechFiles, rate: number): Promise<Recognizer> {
    const key = Object.values(files).join('\n');
    if (this.loaded?.key === key) return this.loaded.recognizer;
    const sherpa: unknown = createRequire(import.meta.url)('sherpa-onnx-node');
    if (!isSherpa(sherpa)) return Promise.reject(new Error('o sherpa-onnx não carregou.'));
    const recognizer = sherpa.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: rate, featureDim: 80 },
      modelConfig: {
        transducer: { encoder: files.encoder, decoder: files.decoder, joiner: files.joiner },
        tokens: files.tokens,
        numThreads: this.threads,
        provider: 'cpu',
        debug: 0,
        modelType: 'nemo_transducer',
      },
      decodingMethod: 'greedy_search',
    });
    this.loaded = { key, recognizer };
    return recognizer;
  }
}
