import { machineContract } from '../../../../shared/contracts/machine.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { LimitsService } from '../services/limits.service';

type Operation = typeof machineContract.limits;

/** `machine:limits`: quantos trabalhos rodam ao mesmo tempo nesta máquina, por tipo. */
export class LimitsHandler implements Handler {
  readonly contract = machineContract.limits;

  constructor(private readonly service: LimitsService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
