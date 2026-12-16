import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { BrowseService } from '../services/browse.service';

type Operation = typeof projectsContract.browse;

/** `projects:browse`: as pastas de dentro de uma pasta da máquina do servidor. */
export class BrowseHandler implements Handler {
  readonly contract = projectsContract.browse;

  constructor(private readonly service: BrowseService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.path));
  }
}
