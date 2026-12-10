import { machineContract } from '../../../../shared/contracts/machine.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { LimitService } from '../services/limit.service';

type Operation = typeof machineContract.limit;

/** `machine:limit`: grava os limites desta máquina (`null`: sem limite). */
export class LimitHandler implements Handler {
  readonly contract = machineContract.limit;

  constructor(private readonly service: LimitService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
