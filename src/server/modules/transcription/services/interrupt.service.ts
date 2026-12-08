import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordingFile } from '../../../../shared/schemas/transcription.schema';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/**
 * Marca como interrompidas as gravações que estavam nos estados dados: ao subir o servidor, as que
 * gravavam ou transcreviam quando ele parou; ao começar outra, a que ainda gravava. Devolve quantas.
 */
export class InterruptService {
  constructor(private readonly recordings: RecordingsRepository) {}

  execute(from: readonly RecordingFile['status'][]): Result<number, AppError> {
    const listed = this.recordings.list();
    if (!listed.ok) return listed;
    const stale = listed.value.filter((recording) => from.includes(recording.status));
    for (const recording of stale) {
      const saved = this.recordings.save({ ...recording, status: 'interrupted' });
      if (!saved.ok) return saved;
    }
    return ok(stale.length);
  }
}
