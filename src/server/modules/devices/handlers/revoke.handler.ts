import { devicesContract } from '../../../../shared/contracts/devices.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { RevokeService } from '../services/revoke.service';

type Operation = typeof devicesContract.revoke;

/** `devices:revoke`: revoga uma máquina pareada. */
export class RevokeHandler implements Handler {
  readonly contract = devicesContract.revoke;

  constructor(private readonly service: RevokeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
