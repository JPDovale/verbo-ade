import { agentsContract } from '../../../../shared/contracts/agents.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { SaveService } from '../services/save.service';

type Operation = typeof agentsContract.save;

/** `agents:save`: cria ou atualiza um agente. */
export class SaveHandler implements Handler {
  readonly contract = agentsContract.save;

  constructor(private readonly service: SaveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const { project, scripts, revision, ...agent } = input;
    return Promise.resolve(this.service.execute(agent, project, scripts, revision));
  }
}
