import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SpeechModels } from '../../../../shared/schemas/transcription.schema';
import type { ModelRepository } from '../repositories/model.repository';

/** Os modelos de fala que o app sabe baixar, cada um com o estado dele nesta máquina, e o escolhido. */
export class ModelsService {
  constructor(private readonly model: ModelRepository) {}

  execute(): Result<SpeechModels, AppError> {
    return this.model.models();
  }
}
