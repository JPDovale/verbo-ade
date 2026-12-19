import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Tuning } from '../../../../shared/schemas/transcription.schema';
import type { TuningRepository } from '../repositories/tuning.repository';

/** Os ajustes do ditado nesta máquina (sem o arquivo, os padrões), com os padrões e os núcleos. */
export class TuningService {
  constructor(private readonly tuning: TuningRepository) {}

  execute(): Result<Tuning, AppError> {
    return this.tuning.read();
  }
}
