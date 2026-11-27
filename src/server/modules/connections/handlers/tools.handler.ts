import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ToolsService } from '../services/tools.service';

type Operation = typeof connectionsContract.tools;

/** `connections:tools`: os servidores MCP da conta como o provedor os vê (as ferramentas de cada um). */
export class ToolsHandler implements Handler {
  readonly contract = connectionsContract.tools;

  constructor(private readonly service: ToolsService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
