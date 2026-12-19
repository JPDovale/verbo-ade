import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SpeechModelId, SpeechModels } from '../../../../shared/schemas/transcription.schema';
import type { ModelRepository } from '../repositories/model.repository';

/**
 * Escolhe o modelo de fala que o ditado e a re-transcrição usam (mesmo um ainda não baixado): a
 * escolha fica na pasta privada e vale da próxima gravação em diante. Devolve os modelos.
 */
export class SelectService {
  constructor(private readonly model: ModelRepository) {}

  execute(id: SpeechModelId): Result<SpeechModels, AppError> {
    const selected = this.model.select(id);
    if (!selected.ok) return selected;
    return this.model.models();
  }
}
