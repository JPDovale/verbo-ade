import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { TrustService } from '../services/trust.service';

type Operation = typeof remotesContract.trust;

/** `remotes:trust`: passa a confiar nas chaves de uma máquina que a pessoa conferiu. */
export class TrustHandler implements Handler {
  readonly contract = remotesContract.trust;

  constructor(private readonly service: TrustService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { fingerprints, ...address } = input;
    return this.service.execute(address, fingerprints);
  }
}
