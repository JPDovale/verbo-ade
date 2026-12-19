import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  DICTATION_DEFAULTS,
  dictationFileStored,
  type Dictation,
  type Tuning,
} from '../../../../shared/schemas/transcription.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { MeterProvider } from '../../../shared/providers/meter/meter.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Na pasta privada: os ajustes do ditado nesta máquina. */
const FILE = 'dictation.yaml';

/** O arquivo não existe, ou não é um YAML: conta como os padrões (os outros erros voltam). */
const ABSENT: readonly string[] = ['not-found', 'invalid-format'];

/** O máximo de threads do padrão: acima disso, o modelo quase não ouve mais rápido. */
const DEFAULT_THREADS = 8;

/** Os ajustes como estão gravados (nenhum, sem o arquivo ou com um que não vale). */
type Stored = Partial<Dictation>;

/**
 * Os ajustes do ditado nesta máquina (`dictation.yaml` na pasta privada, nunca versionado: as
 * threads valem para os núcleos dela): o tamanho do pedaço, as threads do modelo de fala e a
 * supressão de ruído do microfone. Uma chave ausente (ou um arquivo que não vale) é o padrão, e as
 * threads nunca passam dos núcleos da máquina (lidos pelo `meter`). Cada gravação avisa os clientes
 * (`transcription:changed`).
 */
export class TuningRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly meter: MeterProvider,
    private readonly transport?: TransportProvider,
  ) {}

  /** Quantos núcleos esta máquina tem (o teto das threads); sem como ler, um. */
  cores(): number {
    const machine = this.meter.machine();
    return machine.ok ? machine.value.cores : 1;
  }

  /** Os ajustes: os gravados, ou o padrão de cada um que falta, com os padrões e os núcleos. */
  read(): Result<Tuning, AppError> {
    const stored = this.stored();
    if (!stored.ok) return stored;
    const defaults = this.defaults();
    const { chunk, threads, noiseSuppression } = stored.value;
    return ok(
      this.tuningOf({
        chunk: chunk ?? defaults.chunk,
        threads: threads ?? defaults.threads,
        noiseSuppression: noiseSuppression ?? defaults.noiseSuppression,
      }),
    );
  }

  /** As threads do modelo de fala: sempre um número (sem como ler o arquivo, o padrão). */
  threads(): number {
    const tuning = this.read();
    return tuning.ok ? tuning.value.dictation.threads : this.defaults().threads;
  }

  /** Grava os ajustes (o arquivo inteiro) e avisa os clientes. */
  write(dictation: Dictation): Result<Tuning, AppError> {
    const written = this.documents.writeData(FILE, { version: 1, ...dictation });
    if (!written.ok) return written;
    this.transport?.publish(transcriptionEvents.changed, {}, 'tuning');
    return ok(this.tuningOf(dictation));
  }

  /** Os padrões desta máquina: pedaços de 1 s, metade dos núcleos (de 1 a 8) e o ruído tirado. */
  private defaults(): Dictation {
    const threads = Math.min(DEFAULT_THREADS, Math.max(1, Math.floor(this.cores() / 2)));
    return { ...DICTATION_DEFAULTS, threads };
  }

  /** Os ajustes como o servidor os dá, com as threads até os núcleos. */
  private tuningOf(dictation: Dictation): Tuning {
    const cores = this.cores();
    return {
      dictation: { ...dictation, threads: Math.min(cores, dictation.threads) },
      defaults: this.defaults(),
      cores,
    };
  }

  /** Os ajustes gravados; sem o arquivo, ou com um que não vale, nenhum. */
  private stored(): Result<Stored, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return ABSENT.includes(data.error.code) ? ok({}) : data;
    const file = dictationFileStored.safeParse(data.value);
    return ok(file.success ? file.data : {});
  }
}
