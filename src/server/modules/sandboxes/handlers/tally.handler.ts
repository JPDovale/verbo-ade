import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { TallyService } from '../services/tally.service';

type Operation = typeof sandboxesContract.tally;

/** `sandboxes:tally`: quantos sandboxes do projeto rodam, estão a caminho e ocupam o limite. */
export class TallyHandler implements Handler {
  readonly contract = sandboxesContract.tally;

  constructor(private readonly service: TallyService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.project));
  }
}
