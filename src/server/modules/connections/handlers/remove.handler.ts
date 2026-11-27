import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof connectionsContract.remove;

/** `connections:remove`: remove uma conta, a pasta e a chave dela. */
export class RemoveHandler implements Handler {
  readonly contract = connectionsContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = this.service.execute(input.id);
    return Promise.resolve(removed.ok ? ok({ id: removed.value }) : removed);
  }
}
