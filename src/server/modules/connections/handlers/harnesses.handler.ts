import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { HarnessesService } from '../services/harnesses.service';

type Operation = typeof connectionsContract.harnesses;

/** `connections:harnesses`: o que cada harness de agentes do servidor declara. */
export class HarnessesHandler implements Handler {
  readonly contract = connectionsContract.harnesses;

  constructor(private readonly service: HarnessesService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
