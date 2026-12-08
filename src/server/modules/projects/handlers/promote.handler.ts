import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { PromoteService } from '../services/promote.service';

type Operation = typeof projectsContract.promote;

/** `projects:promote`: a pasta dada vira o repositório principal do contexto. */
export class PromoteHandler implements Handler {
  readonly contract = projectsContract.promote;

  constructor(private readonly service: PromoteService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const path = await this.service.execute(input.path, input.folder);
    return path.ok ? ok({ path: path.value }) : path;
  }
}
