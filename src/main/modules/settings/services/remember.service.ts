import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Composer } from '../../../../shared/schemas/settings.schema';
import type { ComposerRepository } from '../repositories/composer.repository';

/** Guarda as escolhas da caixa de mensagem, inteiras, no lugar das anteriores. */
export class RememberService {
  constructor(private readonly composer: ComposerRepository) {}

  execute(composer: Composer): Result<Composer, AppError> {
    return this.composer.save(composer);
  }
}
