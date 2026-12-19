import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  speechChoiceFileStored,
  speechModelIdSchema,
  type SpeechModel,
  type SpeechModelId,
  type SpeechModels,
} from '../../../../shared/schemas/transcription.schema';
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
 * Um modelo do catálogo: o nome, a pasta na pasta privada, a revisão fixa do repositório no Hugging
 * Face de onde vêm os arquivos (todos conferidos pelo SHA-256) e os caminhos que o ouvido recebe,
 * pela família do modelo.
 */
interface Entry {
  readonly name: string;
  readonly folder: string;
  readonly base: string;
  readonly files: readonly ModelFile[];
  readonly speech: (at: (file: ModelFile) => string) => SpeechFiles;
}

/**
 * O Parakeet TDT 0.6B v3 da NVIDIA (25 línguas europeias, português entre elas), um transdutor
 * exportado para ONNX e quantizado em int8 pelo sherpa-onnx.
 */
const PARAKEET = {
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
} as const;

/** O Whisper large-v3-turbo da OpenAI (multilíngue), exportado e quantizado em int8 pelo sherpa-onnx. */
const WHISPER = {
  encoder: {
    name: 'turbo-encoder.int8.onnx',
    size: 674_716_297,
    sha256: 'b02dcdf54f348741e93fe732b67d933c8dcb6735655f710640143081db38878b',
  },
  decoder: {
    name: 'turbo-decoder.int8.onnx',
    size: 361_080_764,
    sha256: '20accd02388482eb3a46bd615631adfdc85e1eb2c7db9ea3f02a40ffe6b81547',
  },
  tokens: {
    name: 'turbo-tokens.txt',
    size: 816_730,
    sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
  },
} as const;

/** Os modelos de fala que o app sabe baixar, cada um na pasta dele. */
const CATALOG: Readonly<Record<SpeechModelId, Entry>> = {
  'parakeet-tdt-0.6b-v3': {
    name: 'Parakeet TDT 0.6B v3',
    folder: 'models/parakeet-tdt-0.6b-v3-int8',
    base: 'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/ed5d745623472f97cfc2e6c2916ee248798fc5a8',
    files: Object.values(PARAKEET),
    speech: (at) => ({
      family: 'transducer',
      encoder: at(PARAKEET.encoder),
      decoder: at(PARAKEET.decoder),
      joiner: at(PARAKEET.joiner),
      tokens: at(PARAKEET.tokens),
    }),
  },
  'whisper-large-v3-turbo': {
    name: 'Whisper large-v3-turbo',
    folder: 'models/whisper-large-v3-turbo-int8',
    base: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-turbo/resolve/2ca6ff69fc878651b770880507669577ac41c2ff',
    files: Object.values(WHISPER),
    speech: (at) => ({
      family: 'whisper',
      encoder: at(WHISPER.encoder),
      decoder: at(WHISPER.decoder),
      tokens: at(WHISPER.tokens),
    }),
  },
};

/** O modelo de quem nunca escolheu (ou cuja escolha não se lê). */
const DEFAULT: SpeechModelId = 'parakeet-tdt-0.6b-v3';

/** A escolha do modelo, na pasta privada (cada máquina baixa os seus modelos). */
const CHOICE = 'transcription.yaml';

/** O download em andamento (ou o último) de um modelo: quanto chegou de cada arquivo e o erro. */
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
 * Os modelos de fala na pasta privada (`models/<modelo>/`): onde ficam os arquivos de cada um, quais
 * já estão lá, o download de cada um (só na memória: um servidor que reinicia no meio recomeça o
 * arquivo que faltava; os inteiros ficam), a escolha (`transcription.yaml`) e o modelo da gravação
 * no ar (o escolhido quando ela começou). Cada mudança é avisada aos clientes.
 */
export class ModelRepository {
  private readonly progress = new Map<SpeechModelId, Progress>();
  private live: SpeechModelId | undefined;

  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** Os arquivos do modelo que ainda não estão na pasta, para baixar (com o destino absoluto). */
  missing(id: SpeechModelId): Result<readonly Remote[], AppError> {
    const entry = CATALOG[id];
    const folder = this.documents.prepare(entry.folder);
    if (!folder.ok) return folder;
    const present = this.present(entry);
    if (!present.ok) return present;
    return ok(
      entry.files
        .filter((file) => !present.value.has(file.name))
        .map((file) => ({
          url: `${entry.base}/${file.name}`,
          target: `${folder.value}/${file.name}`,
          sha256: file.sha256,
        })),
    );
  }

  /** Os caminhos absolutos dos arquivos do modelo, para o ouvido. */
  files(id: SpeechModelId): Result<SpeechFiles, AppError> {
    const entry = CATALOG[id];
    const folder = this.documents.prepare(entry.folder);
    if (!folder.ok) return folder;
    return ok(entry.speech((file) => `${folder.value}/${file.name}`));
  }

  /** Como o modelo está: baixando, pronto (todos os arquivos na pasta), com erro ou faltando. */
  state(id: SpeechModelId): Result<SpeechModel, AppError> {
    const entry = CATALOG[id];
    const present = this.present(entry);
    if (!present.ok) return present;
    const progress = this.progressOf(id);
    const ready = entry.files.every((file) => present.value.has(file.name));
    const sizes = entry.files.map((file) =>
      present.value.has(file.name) ? file.size : (progress.received.get(file.name) ?? 0),
    );
    return ok({
      id,
      name: entry.name,
      status: statusOf(progress, ready),
      received: sizes.reduce((sum, size) => sum + size, 0),
      total: entry.files.reduce((sum, file) => sum + file.size, 0),
      error: progress.error,
    });
  }

  /** Todos os modelos, na ordem do catálogo, e o escolhido. */
  models(): Result<SpeechModels, AppError> {
    const models: SpeechModel[] = [];
    for (const id of speechModelIdSchema.options) {
      const state = this.state(id);
      if (!state.ok) return state;
      models.push(state.value);
    }
    return ok({ selected: this.selected(), models });
  }

  /** Marca o começo do download do modelo; `false` quando já há um andando dele. */
  begin(id: SpeechModelId): boolean {
    const progress = this.progressOf(id);
    if (progress.running) return false;
    progress.running = true;
    progress.received.clear();
    progress.error = null;
    this.changed();
    return true;
  }

  /** Quanto já chegou de um arquivo do modelo (os avisos em sequência rápida viram um só). */
  advance(id: SpeechModelId, target: string, received: number): void {
    this.progressOf(id).received.set(target.split('/').at(-1) ?? target, received);
    this.changed();
  }

  /** O fim do download do modelo: bem (`null`) ou com o erro. */
  end(id: SpeechModelId, error: string | null): void {
    const progress = this.progressOf(id);
    progress.running = false;
    progress.error = error;
    this.changed();
  }

  /**
   * Apaga a pasta do modelo inteira (com o que um download deixou pela metade) e devolve ele já por
   * baixar; recusado (`busy`) enquanto ele baixa. A escolha não muda.
   */
  erase(id: SpeechModelId): Result<SpeechModel, AppError> {
    const progress = this.progressOf(id);
    if (progress.running)
      return fail({
        code: 'busy',
        message: 'Esse modelo está baixando: espere o download acabar para removê-lo.',
      });
    const removed = this.documents.remove(CATALOG[id].folder);
    if (!removed.ok) return removed;
    progress.received.clear();
    progress.error = null;
    this.changed();
    return this.state(id);
  }

  /** O modelo escolhido; sem escolha, ou com uma que não se lê, o Parakeet. */
  selected(): SpeechModelId {
    const data = this.documents.readData(CHOICE);
    const file = speechChoiceFileStored.safeParse(data.ok ? data.value : { version: 1 });
    return (file.success ? file.data.model : undefined) ?? DEFAULT;
  }

  /** Grava a escolha do modelo (que vale da próxima gravação em diante) e avisa os clientes. */
  select(id: SpeechModelId): Result<SpeechModelId, AppError> {
    const written = this.documents.writeData(CHOICE, { version: 1, model: id });
    if (!written.ok) return written;
    this.changed();
    return ok(id);
  }

  /** Guarda o modelo da gravação que começa: ele vale para ela inteira. */
  hold(id: SpeechModelId): void {
    this.live = id;
  }

  /** O modelo da gravação no ar: o escolhido quando ela começou (antes de alguma, o escolhido). */
  held(): SpeechModelId {
    return this.live ?? this.selected();
  }

  /** O andamento do download do modelo (um vazio, antes do primeiro). */
  private progressOf(id: SpeechModelId): Progress {
    const known = this.progress.get(id);
    if (known !== undefined) return known;
    const progress: Progress = { running: false, received: new Map(), error: null };
    this.progress.set(id, progress);
    return progress;
  }

  /** Os nomes dos arquivos inteiros que já estão na pasta (um `.part` de download não conta). */
  private present(entry: Entry): Result<ReadonlySet<string>, AppError> {
    const entries = this.documents.list(entry.folder);
    if (!entries.ok) return entries;
    return ok(
      new Set(entries.value.filter((found) => found.kind === 'file').map((found) => found.name)),
    );
  }

  private changed(): void {
    this.transport?.publish(transcriptionEvents.changed, {}, 'model');
  }
}
