import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SpeechModel, SpeechModelId } from '../../../../shared/schemas/transcription.schema';
import type { ModelRepository } from '../repositories/model.repository';

/**
 * Remove os arquivos de um modelo de fala desta máquina (recusado enquanto ele baixa). A escolha
 * fica: com o escolhido removido, o ditado volta a pedir o download. Devolve o modelo por baixar.
 */
export class EraseService {
  constructor(private readonly model: ModelRepository) {}

  execute(id: SpeechModelId): Result<SpeechModel, AppError> {
    return this.model.erase(id);
  }
}
