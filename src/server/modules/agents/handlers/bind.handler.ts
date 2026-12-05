import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { BindService } from '../services/bind.service';

type Operation = typeof connectionsContract.bind;

/** `connections:bind`: liga um agente a uma conta (ou desfaz a ligação). */
export class BindHandler implements Handler {
  readonly contract = connectionsContract.bind;

  constructor(private readonly service: BindService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
