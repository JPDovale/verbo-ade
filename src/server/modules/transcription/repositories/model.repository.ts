import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SpeechModel } from '../../../../shared/schemas/transcription.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { Remote } from '../../../shared/providers/download/download.provider';
import type { SpeechFiles } from '../../../shared/providers/speech/speech.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Um arquivo do modelo: o nome, o tamanho e o SHA-256 que ele tem de ter. */
interface ModelFile {
  readonly name: string;
  readonly size: number;
  readonly sha256: string;
}

/**
 * O modelo de fala: o Parakeet TDT 0.6B v3 da NVIDIA (25 línguas europeias, português entre elas),
 * exportado para ONNX e quantizado em int8 pelo sherpa-onnx. Os arquivos vêm de uma revisão fixa
 * do repositório no Hugging Face e são conferidos pelo SHA-256.
 */
const MODEL = {
  name: 'Parakeet TDT 0.6B v3',
  folder: 'models/parakeet-tdt-0.6b-v3-int8',
  base: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/ed5d745623472f97cfc2e6c2916ee248798fc5a8',
  files: {
    encoder: {
      name: 'encoder.int8.onnx',
      size: 652_282_294,
      sha256: '1afbe69c1ffdabee94755f42e4daf1d93549131a3da11356bda84fcef0f2c479',
    },
    decoder: {
      name: 'decoder.int8.onnx',
      size: 11_845_274,
      sha256: '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5',
    },
    joiner: {
      name: 'joiner.int8.onnx',
      size: 6_355_277,
      sha256: 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98',
    },
    tokens: {
      name: 'tokens.txt',
      size: 93_939,
      sha256: 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d',
    },
  },
} as const;

const FILES: readonly ModelFile[] = Object.values(MODEL.files);

const TOTAL = FILES.reduce((sum, file) => sum + file.size, 0);

/** O download em andamento (ou o último): quanto chegou de cada arquivo e o erro, se parou. */
interface Progress {
  running: boolean;
  readonly received: Map<string, number>;
  error: string | null;
}

/** O estado do modelo: o download andando vem antes de tudo; depois, se os arquivos estão lá. */
function statusOf(progress: Progress, ready: boolean): SpeechModel['status'] {
  if (progress.running) return 'downloading';
  if (ready) return 'ready';
  return progress.error === null ? 'missing' : 'failed';
}

/**
 * O modelo de fala na pasta privada (`models/<modelo>/`): onde ficam os arquivos, quais já estão
 * lá e o download, que fica só na memória (um servidor que reinicia no meio recomeça o arquivo que
 * faltava; os inteiros ficam). Cada passo do download é avisado aos clientes.
 */
export class ModelRepository {
  private readonly progress: Progress = { running: false, received: new Map(), error: null };

  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** Os arquivos que ainda não estão na pasta, para baixar (com o destino absoluto de cada um). */
  missing(): Result<readonly Remote[], AppError> {
    const folder = this.documents.prepare(MODEL.folder);
    if (!folder.ok) return folder;
    const present = this.present();
    if (!present.ok) return present;
    return ok(
      FILES.filter((file) => !present.value.has(file.name)).map((file) => ({
        url: `${MODEL.base}/${file.name}`,
        target: `${folder.value}/${file.name}`,
        sha256: file.sha256,
      })),
    );
  }

  /** Os caminhos absolutos dos arquivos do modelo, para o ouvido. */
  files(): Result<SpeechFiles, AppError> {
    const folder = this.documents.prepare(MODEL.folder);
    if (!folder.ok) return folder;
    const at = (file: ModelFile): string => `${folder.value}/${file.name}`;
    return ok({
      encoder: at(MODEL.files.encoder),
      decoder: at(MODEL.files.decoder),
      joiner: at(MODEL.files.joiner),
      tokens: at(MODEL.files.tokens),
    });
  }

  /** Como o modelo está: baixando, pronto (todos os arquivos na pasta), com erro ou faltando. */
  state(): Result<SpeechModel, AppError> {
    const present = this.present();
    if (!present.ok) return present;
    const ready = FILES.every((file) => present.value.has(file.name));
    const received = FILES.reduce(
      (sum, file) =>
        sum +
        (present.value.has(file.name) ? file.size : (this.progress.received.get(file.name) ?? 0)),
      0,
    );
    const status = statusOf(this.progress, ready);
    return ok({ name: MODEL.name, status, received, total: TOTAL, error: this.progress.error });
  }

  /** Marca o começo de um download; `false` quando já há um andando. */
  begin(): boolean {
    if (this.progress.running) return false;
    this.progress.running = true;
    this.progress.received.clear();
    this.progress.error = null;
    this.changed();
    return true;
  }

  /** Quanto já chegou de um arquivo (os avisos em sequência rápida viram um só). */
  advance(target: string, received: number): void {
    this.progress.received.set(target.split('/').at(-1) ?? target, received);
    this.changed();
  }

  /** O fim do download: bem (`null`) ou com o erro. */
  end(error: string | null): void {
    this.progress.running = false;
    this.progress.error = error;
    this.changed();
  }

  /** Os nomes dos arquivos inteiros que já estão na pasta (um `.part` de download não conta). */
  private present(): Result<ReadonlySet<string>, AppError> {
    const entries = this.documents.list(MODEL.folder);
    if (!entries.ok) return entries;
    return ok(
      new Set(entries.value.filter((entry) => entry.kind === 'file').map((entry) => entry.name)),
    );
  }

  private changed(): void {
    this.transport?.publish(transcriptionEvents.changed, {}, 'model');
  }
}
