import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BranchesService } from '../services/branches.service';

type Operation = typeof projectsContract.branches;

/** `projects:branches`: as branches do repositório, a atual e a base do projeto. */
export class BranchesHandler implements Handler {
  readonly contract = projectsContract.branches;

  constructor(private readonly service: BranchesService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const found = this.service.execute(input.path);
    return Promise.resolve(
      found.ok
        ? ok({
            branches: [...found.value.branches],
            current: found.value.current,
            base: found.value.base,
          })
        : found,
    );
  }
}
