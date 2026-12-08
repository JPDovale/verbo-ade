import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/** Apaga uma gravação (o áudio e o texto); uma que ainda está sendo transcrita espera. */
export class RemoveService {
  constructor(private readonly recordings: RecordingsRepository) {}

  execute(id: string): Result<string, AppError> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    if (read.value.status === 'transcribing')
      return fail({
        code: 'busy',
        message: 'Essa gravação está sendo transcrita: espere terminar.',
      });
    return this.recordings.remove(id);
  }
}
