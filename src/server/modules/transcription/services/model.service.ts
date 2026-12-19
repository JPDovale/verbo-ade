import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SpeechModel } from '../../../../shared/schemas/transcription.schema';
import type { ModelRepository } from '../repositories/model.repository';

/** Como o modelo de fala escolhido está nesta máquina: faltando, baixando, pronto ou com erro. */
export class ModelService {
  constructor(private readonly model: ModelRepository) {}

  execute(): Result<SpeechModel, AppError> {
    return this.model.state(this.model.selected());
  }
}
