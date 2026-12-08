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
 */
export class TranscribeService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly model: ModelRepository,
    private readonly speech: SpeechProvider,
  ) {}

  async execute(id: string): Promise<Result<Recording, AppError>> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    if (read.value.status === 'transcribing')
      return fail({ code: 'busy', message: 'Essa gravação já está sendo transcrita.' });
    const files = this.files();
    if (!files.ok) return this.failed(read.value, files.error);
    const started = this.recordings.save({ ...read.value, status: 'transcribing', error: null });
    if (!started.ok) return started;
    const chunks = this.recordings.chunks(id);
    if (!chunks.ok) return this.failed(started.value, chunks.error);
    const segments = segmentsOf(chunks.value);
    if (!segments.ok) return this.failed(started.value, segments.error);
    const heard = await this.speech.transcribe(files.value, segments.value, SAMPLE_RATE);
    if (!heard.ok) return this.failed(started.value, heard.error);
    const saved = this.recordings.save({
      ...started.value,
      status: 'transcribed',
      text: heard.value,
    });
    return saved.ok ? ok(this.recordings.view(saved.value)) : saved;
  }

  /** Os arquivos do modelo, quando ele está pronto nesta máquina. */
  private files(): Result<SpeechFiles, AppError> {
    const state = this.model.state();
    if (!state.ok) return state;
    return state.value.status === 'ready' ? this.model.files() : fail(MISSING);
  }

  /** Guarda a falha na gravação (ela continua lá para tentar de novo) e devolve o erro. */
  private failed(recording: RecordingFile, error: AppError): Result<Recording, AppError> {
    const saved = this.recordings.save({ ...recording, status: 'failed', error: error.message });
    return saved.ok ? fail(error) : saved;
  }
}
