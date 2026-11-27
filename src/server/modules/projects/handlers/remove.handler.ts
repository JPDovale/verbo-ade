import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof projectsContract.remove;

/** `projects:remove`: fecha o projeto nesta máquina. */
export class RemoveHandler implements Handler {
  readonly contract = projectsContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = this.service.execute(input.path);
    return Promise.resolve(removed.ok ? ok({ path: removed.value }) : removed);
  }
}
