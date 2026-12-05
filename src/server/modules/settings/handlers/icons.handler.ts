import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { AppearanceService } from '../services/appearance.service';

type Operation = typeof settingsContract.icons;

/** `settings:icons`: troca o pacote de ícones. */
export class IconsHandler implements Handler {
  readonly contract = settingsContract.icons;

  constructor(private readonly service: AppearanceService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute({ icons: input.icons }));
  }
}
