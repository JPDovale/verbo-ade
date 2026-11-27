import { hostContract } from '../../../../shared/contracts/host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { StatusService } from '../services/status.service';

type Operation = typeof hostContract.status;

/** `host:status`: como está o servidor. */
export class StatusHandler implements Handler {
  readonly contract = hostContract.status;

  constructor(private readonly service: StatusService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
