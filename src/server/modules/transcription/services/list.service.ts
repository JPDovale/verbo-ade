import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Recording } from '../../../../shared/schemas/transcription.schema';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/** As gravações guardadas, da mais nova para a mais velha. */
export class ListService {
  constructor(private readonly recordings: RecordingsRepository) {}

  execute(): Result<readonly Recording[], AppError> {
    const listed = this.recordings.list();
    if (!listed.ok) return listed;
    return ok(listed.value.map((recording) => this.recordings.view(recording)));
  }
}
