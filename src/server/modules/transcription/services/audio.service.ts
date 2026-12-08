import type { AppError } from '../../../../shared/kernel/error';
import { thrown } from '../../../../shared/kernel/log';
import { decodePcm, wavOf } from '../../../../shared/kernel/pcm';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { SAMPLE_RATE } from '../../../../shared/schemas/transcription.schema';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/** O áudio de uma gravação num WAV (em base64), para a pessoa ouvir. */
export class AudioService {
  constructor(private readonly recordings: RecordingsRepository) {}

  execute(id: string): Result<string, AppError> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    const chunks = this.recordings.chunks(id);
    if (!chunks.ok) return chunks;
    try {
      return ok(wavOf(decodePcm(chunks.value), SAMPLE_RATE));
    } catch (error) {
      return fail({
        code: 'audio-invalid',
        message: `O áudio da gravação não se lê: ${thrown(error)}`,
      });
    }
  }
}
