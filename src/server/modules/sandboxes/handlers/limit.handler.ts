import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { LimitService } from '../services/limit.service';

type Operation = typeof sandboxesContract.limit;

/** `sandboxes:limit`: quantos sandboxes do projeto podem estar no ar ao mesmo tempo nesta máquina. */
export class LimitHandler implements Handler {
  readonly contract = sandboxesContract.limit;

  constructor(private readonly service: LimitService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const limit = await this.service.execute(input.project, input.limit);
    return limit.ok ? ok({ project: input.project, limit: limit.value }) : limit;
  }
}
