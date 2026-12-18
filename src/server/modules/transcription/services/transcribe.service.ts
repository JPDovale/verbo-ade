import type { AppError } from '../../../../shared/kernel/error';
import { thrown } from '../../../../shared/kernel/log';
import { decodePcm, speechSegments } from '../../../../shared/kernel/pcm';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  SAMPLE_RATE,
  type Recording,
  type RecordingFile,
} from '../../../../shared/schemas/transcription.schema';
import type { SpeechFiles, SpeechProvider } from '../../../shared/providers/speech/speech.provider';
import type { Heard, HeardRepository } from '../repositories/heard.repository';
import type { ModelRepository } from '../repositories/model.repository';
import type { RecordingsRepository } from '../repositories/recordings.repository';

const MISSING: AppError = {
  code: 'model-missing',
  message:
    'O modelo de fala ainda não foi baixado. Baixe em Configurações → Transcrição; a gravação fica guardada lá.',
};

/** Os trechos da fala de uma gravação, para o modelo ouvir. */
function segmentsOf(chunks: readonly string[]): Result<readonly Int16Array[], AppError> {
  try {
    return ok(speechSegments(decodePcm(chunks), SAMPLE_RATE));
  } catch (error) {
    return fail({
      code: 'audio-invalid',
      message: `O áudio da gravação não se lê: ${thrown(error)}`,
    });
  }
}

/**
 * Transcreve uma gravação com todo o áudio que chegou dela: parar de gravar é isso, e uma gravação
 * que falhou ou foi interrompida é transcrita de novo do mesmo jeito. O texto (ou o motivo da
 * falha) fica guardado na gravação, para a pessoa achar depois.
 *
 * A gravação que estava no ar já foi ouvida trecho a trecho enquanto gravava: quando o que se ouviu
 * dela é coerente (os mesmos pedaços que estão no disco, sem nada que o invalidou), a transcrição
 * espera o trecho que está com o modelo e ouve só o resto. Senão, e sempre ao transcrever de novo,
 * ela lê todos os pedaços e ouve tudo.
 */
export class TranscribeService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly model: ModelRepository,
    private readonly speech: SpeechProvider,
    private readonly heard: HeardRepository,
  ) {}

  async execute(id: string): Promise<Result<Recording, AppError>> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    if (read.value.status === 'transcribing')
      return fail({ code: 'busy', message: 'Essa gravação já está sendo transcrita.' });
    const files = this.files(read.value);
    if (!files.ok) {
      this.heard.discard(id);
      return this.failed(read.value, files.error);
    }
    const started = this.recordings.save({ ...read.value, status: 'transcribing', error: null });
    const listened = this.heard.take(id);
    if (!started.ok) return started;
    const kept = read.value.status === 'recording' ? listened : undefined;
    const heard =
      (await this.remainder(id, kept, files.value)) ?? (await this.whole(id, files.value));
    if (!heard.ok) return this.failed(started.value, heard.error);
    const saved = this.recordings.save({
      ...started.value,
      status: 'transcribed',
      text: heard.value,
    });
    return saved.ok ? ok(this.recordings.view(saved.value)) : saved;
  }

  /**
   * O texto com o que já se ouviu da gravação mais o resto: espera o trecho que está com o modelo,
   * assume os que esperavam a vez (sem ouvi-los duas vezes) e ouve só eles e o trecho em aberto.
   * `undefined` quando o que se ouviu não serve (falta, não é coerente ou o modelo falhou nele).
   */
  private async remainder(
    id: string,
    heard: Heard | undefined,
    files: SpeechFiles,
  ): Promise<Result<string, AppError> | undefined> {
    if (heard === undefined || !this.coherent(id, heard)) return undefined;
    const last = await heard.hearing;
    if (last?.ok === false) return undefined;
    const texts = last === undefined ? heard.texts : [...heard.texts, last.value];
    const rest = [...heard.waiting, ...speechSegments(heard.open, SAMPLE_RATE)];
    const tail = await this.speech.transcribe(files, rest, SAMPLE_RATE);
    if (!tail.ok) return tail;
    return ok([...texts, tail.value].filter((text) => text !== '').join(' '));
  }

  /**
   * Se o que se ouviu vale para os pedaços que estão no disco agora: nada o invalidou e os números
   * juntados são os mesmos dos arquivos (nem um a mais, nem um a menos).
   */
  private coherent(id: string, heard: Heard): boolean {
    if (!heard.valid) return false;
    const stored = this.recordings.sequences(id);
    if (!stored.ok) return false;
    const joined = new Set(heard.sequences);
    return (
      stored.value.length === joined.size && stored.value.every((sequence) => joined.has(sequence))
    );
  }

  /** Lê todos os pedaços da gravação e ouve tudo. */
  private whole(id: string, files: SpeechFiles): Promise<Result<string, AppError>> {
    const chunks = this.recordings.chunks(id);
    if (!chunks.ok) return Promise.resolve(chunks);
    const segments = segmentsOf(chunks.value);
    if (!segments.ok) return Promise.resolve(segments);
    return this.speech.transcribe(files, segments.value, SAMPLE_RATE);
  }

  /**
   * Os arquivos do modelo, quando ele está pronto nesta máquina: o da gravação no ar é o que ela
   * guardou ao começar; qualquer outra (de novo, interrompida) usa a escolha de agora.
   */
  private files(recording: RecordingFile): Result<SpeechFiles, AppError> {
    const model = recording.status === 'recording' ? this.model.held() : this.model.selected();
    const state = this.model.state(model);
    if (!state.ok) return state;
    return state.value.status === 'ready' ? this.model.files(model) : fail(MISSING);
  }

  /** Guarda a falha na gravação (ela continua lá para tentar de novo) e devolve o erro. */
  private failed(recording: RecordingFile, error: AppError): Result<Recording, AppError> {
    const saved = this.recordings.save({ ...recording, status: 'failed', error: error.message });
    return saved.ok ? fail(error) : saved;
  }
}
