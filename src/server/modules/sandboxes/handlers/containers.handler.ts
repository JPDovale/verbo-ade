import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ContainersService } from '../services/containers.service';

type Operation = typeof sandboxesContract.containers;

/** `sandboxes:containers`: os serviços dos composes do sandbox, marcados ou não, e os no ar agora. */
export class ContainersHandler implements Handler {
  readonly contract = sandboxesContract.containers;

  constructor(private readonly service: ContainersService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const containers = await this.service.execute(input.id);
    return containers.ok ? ok({ containers: containers.value }) : containers;
  }
}
