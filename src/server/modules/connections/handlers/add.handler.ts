import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { JoinService } from '../services/join.service';

type Operation = typeof connectionsContract.add;

/** `connections:add`: registra uma conta, com a pasta isolada dela. */
export class AddHandler implements Handler {
  readonly contract = connectionsContract.add;

  constructor(private readonly service: JoinService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
