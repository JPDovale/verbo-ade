import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ThemeService } from '../services/theme.service';

type Operation = typeof settingsContract.theme;

/** `settings:theme`: troca o tema. */
export class ThemeHandler implements Handler {
  readonly contract = settingsContract.theme;

  constructor(private readonly service: ThemeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.theme));
  }
}
