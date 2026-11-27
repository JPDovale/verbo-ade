import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ValidateService } from '../services/validate.service';

type Operation = typeof settingsContract.validate;

/** `settings:validate`: confere as pastas do usuário. */
export class ValidateHandler implements Handler {
  readonly contract = settingsContract.validate;

  constructor(private readonly service: ValidateService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
