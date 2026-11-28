import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { MineService } from '../services/mine.service';

type Operation = typeof projectsContract.mine;

/** `projects:mine`: quem é a pessoa no projeto e como os agentes rodam para ela. */
export class MineHandler implements Handler {
  readonly contract = projectsContract.mine;

  constructor(private readonly service: MineService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const mine = this.service.execute(input.path);
    return Promise.resolve(
      mine.ok
        ? ok({
            person: mine.value.person,
            runtimes: { ...mine.value.runtimes },
            accounts: { ...mine.value.accounts },
          })
        : mine,
    );
  }
}
