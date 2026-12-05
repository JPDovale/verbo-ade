import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import { composerMisfit } from '../../../../shared/schemas/harness.schema';
import type { Composer } from '../../../../shared/schemas/settings.schema';
import type { ComposerRepository } from '../repositories/composer.repository';
import type { RuntimePort } from '../../connections/public.port';

/**
 * Guarda as escolhas da caixa de mensagem, inteiras, no lugar das anteriores. O esforço e as
 * aprovações têm de ser de algum dos harnesses registrados.
 */
export class RememberService {
  constructor(
    private readonly composer: ComposerRepository,
    private readonly runtimes: RuntimePort,
  ) {}

  execute(composer: Composer): Result<Composer, AppError> {
    const wrong = composerMisfit(this.runtimes.descriptors, composer);
    if (wrong !== undefined) return fail({ code: 'invalid-composer', message: wrong });
    return this.composer.save(composer);
  }
}
