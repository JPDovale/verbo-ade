import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { RememberService } from '../services/remember.service';

type Operation = typeof settingsContract.remember;

/** `settings:remember`: guarda as escolhas da caixa de mensagem. */
export class RememberHandler implements Handler {
  readonly contract = settingsContract.remember;

  constructor(private readonly service: RememberService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.composer));
  }
}
