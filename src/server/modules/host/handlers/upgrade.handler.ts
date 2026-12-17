import { hostContract } from '../../../../shared/contracts/host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { UpgradeService } from '../services/upgrade.service';

type Operation = typeof hostContract.upgrade;

/** `host:upgrade`: começa (ou acompanha) a sincronização com a versão da interface. */
export class UpgradeHandler implements Handler {
  readonly contract = hostContract.upgrade;

  constructor(private readonly service: UpgradeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.version));
  }
}
