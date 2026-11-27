import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ConfigureService } from '../services/configure.service';

type Operation = typeof connectionsContract.configure;

/** `connections:configure`: troca os servidores MCP da conta. */
export class ConfigureHandler implements Handler {
  readonly contract = connectionsContract.configure;

  constructor(private readonly service: ConfigureService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input));
  }
}
