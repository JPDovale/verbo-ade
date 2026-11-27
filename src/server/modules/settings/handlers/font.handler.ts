import { settingsContract } from '../../../../shared/contracts/settings.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { FontService } from '../services/font.service';

type Operation = typeof settingsContract.font;

/** `settings:font`: troca a fonte do app (ou volta à padrão). */
export class FontHandler implements Handler {
  readonly contract = settingsContract.font;

  constructor(private readonly service: FontService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.font));
  }
}
