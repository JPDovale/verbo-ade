import { hostContract } from '../../../../shared/contracts/host.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { NetworkService } from '../services/network.service';

type Operation = typeof hostContract.network;

/** `host:network`: liga, muda ou desliga o acesso pela rede, já aplicado. */
export class NetworkHandler implements Handler {
  readonly contract = hostContract.network;

  constructor(private readonly service: NetworkService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input);
  }
}
