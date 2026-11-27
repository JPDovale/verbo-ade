import { devicesContract } from '../../../../shared/contracts/devices.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof devicesContract.list;

/** `devices:list`: as máquinas pareadas. */
export class ListHandler implements Handler {
  readonly contract = devicesContract.list;

  constructor(private readonly service: ListService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
