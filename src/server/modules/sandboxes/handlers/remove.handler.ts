import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DisbandService } from '../services/disband.service';

type Operation = typeof sandboxesContract.remove;

/** `sandboxes:remove`: para e apaga o sandbox, liberando as portas. */
export class RemoveHandler implements Handler {
  readonly contract = sandboxesContract.remove;

  constructor(private readonly service: DisbandService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = await this.service.execute(input.id);
    return removed.ok ? ok({ id: removed.value }) : removed;
  }
}
