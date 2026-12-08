import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { GatherService } from '../services/gather.service';

type Operation = typeof sandboxesContract.start;

/** `sandboxes:start`: sobe a aplicação do sandbox. */
export class StartHandler implements Handler {
  readonly contract = sandboxesContract.start;

  constructor(private readonly service: GatherService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
