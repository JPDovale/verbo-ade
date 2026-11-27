import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { StatusService } from '../services/status.service';

type Operation = typeof connectionsContract.status;

/** `connections:status`: se uma conta está conectada. */
export class StatusHandler implements Handler {
  readonly contract = connectionsContract.status;

  constructor(private readonly service: StatusService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
