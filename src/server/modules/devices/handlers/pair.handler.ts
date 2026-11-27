import { devicesContract } from '../../../../shared/contracts/devices.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { CodeService } from '../services/code.service';

type Operation = typeof devicesContract.pair;

/** `devices:pair`: um código de pareamento para outra máquina. */
export class PairHandler implements Handler {
  readonly contract = devicesContract.pair;

  constructor(private readonly service: CodeService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
