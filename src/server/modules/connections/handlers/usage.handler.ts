import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { UsageService } from '../services/usage.service';

type Operation = typeof connectionsContract.usage;

/** `connections:usage`: o uso do plano de cada conta desta máquina. */
export class UsageHandler implements Handler {
  readonly contract = connectionsContract.usage;

  constructor(private readonly service: UsageService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute();
  }
}
