import { machineContract } from '../../../../shared/contracts/machine.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { UsageService } from '../services/usage.service';

type Operation = typeof machineContract.usage;

/** `machine:usage`: o quanto a máquina gasta de CPU, de memória e de GPU (quando tem) agora. */
export class UsageHandler implements Handler {
  readonly contract = machineContract.usage;

  constructor(private readonly service: UsageService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute();
  }
}
