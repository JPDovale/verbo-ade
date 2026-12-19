import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Dictation, Tuning } from '../../../../shared/schemas/transcription.schema';
import type { TuningRepository } from '../repositories/tuning.repository';

/**
 * Grava os ajustes do ditado nesta máquina, que valem no próximo ditado. Threads acima dos núcleos
 * dela são recusadas (`too-many-threads`), sem gravar nada.
 */
export class TuneService {
  constructor(private readonly tuning: TuningRepository) {}

  execute(dictation: Dictation): Result<Tuning, AppError> {
    const cores = this.tuning.cores();
    if (dictation.threads > cores)
      return fail({
        code: 'too-many-threads',
        message: `Esta máquina tem ${String(cores)} núcleo(s): escolha até ${String(cores)} thread(s).`,
      });
    return this.tuning.write(dictation);
  }
}
