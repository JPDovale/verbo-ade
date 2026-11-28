import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { PickService } from '../services/pick.service';

type Operation = typeof projectsContract.pick;

/** `projects:pick`: a conta com que um agente do projeto roda para a pessoa. */
export class PickHandler implements Handler {
  readonly contract = projectsContract.pick;

  constructor(private readonly service: PickService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const picked = this.service.execute(input.path, input.agent, input.connection);
    return Promise.resolve(picked.ok ? ok({ accounts: { ...picked.value } }) : picked);
  }
}
