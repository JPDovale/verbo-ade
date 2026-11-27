import { agentsContract } from '../../../../shared/contracts/agents.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ListService } from '../services/list.service';

type Operation = typeof agentsContract.list;

/** `agents:list`: os agentes da pasta de configuração, e os arquivos inválidos dela. */
export class ListHandler implements Handler {
  readonly contract = agentsContract.list;

  constructor(private readonly service: ListService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.project));
  }
}
