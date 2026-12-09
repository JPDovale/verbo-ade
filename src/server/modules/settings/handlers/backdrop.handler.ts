import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { AppearanceService } from '../services/appearance.service';

type Operation = typeof settingsContract.backdrop;

/** `settings:backdrop`: troca o fundo atrás das janelas. */
export class BackdropHandler implements Handler {
  readonly contract = settingsContract.backdrop;

  constructor(private readonly service: AppearanceService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute({ backdrop: input.backdrop }));
  }
}
