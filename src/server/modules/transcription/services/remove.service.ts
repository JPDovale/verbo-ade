import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { HeardRepository } from '../repositories/heard.repository';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/**
 * Apaga uma gravação (o áudio, o texto e o que se ouviu dela na memória); uma que ainda está sendo
 * transcrita espera.
 */
export class RemoveService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly heard: HeardRepository,
  ) {}

  execute(id: string): Result<string, AppError> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    if (read.value.status === 'transcribing')
      return fail({
        code: 'busy',
        message: 'Essa gravação está sendo transcrita: espere terminar.',
      });
    this.heard.discard(id);
    return this.recordings.remove(id);
  }
}
