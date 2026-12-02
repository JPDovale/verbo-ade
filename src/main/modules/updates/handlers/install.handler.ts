import { updatesContract } from '../../../../shared/contracts/updates.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { InstallService } from '../services/install.service';

type Install = typeof updatesContract.install;

/** `updates:install`: reinicia o app para instalar a versão baixada. */
export class InstallHandler implements Handler {
  readonly contract = updatesContract.install;

  constructor(private readonly service: InstallService) {}

  handle(_input: InputOf<Install>): Promise<Result<OutputOf<Install>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
