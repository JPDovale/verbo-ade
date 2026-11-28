import { agentsContract } from '../../../../shared/contracts/agents.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ScriptsService } from '../services/scripts.service';

type Operation = typeof agentsContract.scripts;

/** `agents:scripts`: os scripts dos evals de um agente. */
export class ScriptsHandler implements Handler {
  readonly contract = agentsContract.scripts;

  constructor(private readonly service: ScriptsService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.slug, input.project));
  }
}
