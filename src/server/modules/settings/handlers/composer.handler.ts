import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ComposerService } from '../services/composer.service';

type Operation = typeof settingsContract.composer;

/** `settings:composer`: as últimas escolhas da caixa de mensagem. */
export class ComposerHandler implements Handler {
  readonly contract = settingsContract.composer;

  constructor(private readonly service: ComposerService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
