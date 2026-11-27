import { agentsContract } from '../../../../shared/contracts/agents.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { GetService } from '../services/get.service';

type Operation = typeof agentsContract.get;

/** `agents:get`: um agente, pelo nome do arquivo. */
export class GetHandler implements Handler {
  readonly contract = agentsContract.get;

  constructor(private readonly service: GetService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.slug, input.project));
  }
}
