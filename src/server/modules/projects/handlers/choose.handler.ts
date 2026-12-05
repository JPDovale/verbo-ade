import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ChooseService } from '../services/choose.service';

type Operation = typeof projectsContract.choose;

/** `projects:choose`: como um agente do projeto roda para a pessoa. */
export class ChooseHandler implements Handler {
  readonly contract = projectsContract.choose;

  constructor(private readonly service: ChooseService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const chosen = await this.service.execute(input.path, input.agent, input.runtime);
    return chosen.ok ? ok({ runtimes: { ...chosen.value } }) : chosen;
  }
}
