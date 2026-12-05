import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BaseService } from '../services/base.service';

type Operation = typeof projectsContract.base;

/** `projects:base`: escolhe (ou tira) a branch base do projeto. */
export class BaseHandler implements Handler {
  readonly contract = projectsContract.base;

  constructor(private readonly service: BaseService) {}

  async handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const chosen = await this.service.execute(input.path, input.branch);
    return chosen.ok ? ok({ base: chosen.value }) : chosen;
  }
}
