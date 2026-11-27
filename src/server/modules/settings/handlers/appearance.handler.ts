import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { AppearanceService } from '../services/appearance.service';

type Operation = typeof settingsContract.appearance;

/** `settings:appearance`: a aparência guardada. */
export class AppearanceHandler implements Handler {
  readonly contract = settingsContract.appearance;

  constructor(private readonly service: AppearanceService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
