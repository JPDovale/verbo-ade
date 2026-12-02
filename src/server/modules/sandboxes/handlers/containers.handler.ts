import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { PartsService } from '../services/parts.service';

type Operation = typeof sandboxesContract.containers;

/**
 * `sandboxes:containers`: os serviços dos composes do sandbox, marcados ou não, e os no ar agora; e
 * as portas com comando próprio, marcadas ou não.
 */
export class ContainersHandler implements Handler {
  readonly contract = sandboxesContract.containers;

  constructor(private readonly service: PartsService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return await this.service.execute(input.id);
  }
}
