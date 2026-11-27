import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { McpsService } from '../services/mcps.service';

type Operation = typeof connectionsContract.mcps;

/** `connections:mcps`: os servidores MCP da conta. */
export class McpsHandler implements Handler {
  readonly contract = connectionsContract.mcps;

  constructor(private readonly service: McpsService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
