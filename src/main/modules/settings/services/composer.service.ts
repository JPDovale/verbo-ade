import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Composer } from '../../../../shared/schemas/settings.schema';
import type { ComposerRepository } from '../repositories/composer.repository';

/** As últimas escolhas da caixa de mensagem (sem nada guardado, nenhuma). */
export class ComposerService {
  constructor(private readonly composer: ComposerRepository) {}

  execute(): Result<Composer, AppError> {
    return this.composer.composer();
  }
}
