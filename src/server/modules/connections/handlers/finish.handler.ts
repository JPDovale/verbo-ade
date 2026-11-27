import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { FinishService } from '../services/finish.service';

type Operation = typeof connectionsContract.finish;

/** `connections:finish`: espera o login da conta terminar. */
export class FinishHandler implements Handler {
  readonly contract = connectionsContract.finish;

  constructor(private readonly service: FinishService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
