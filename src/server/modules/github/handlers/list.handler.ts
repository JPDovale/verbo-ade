import { githubContract } from '../../../../shared/contracts/github.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ListService } from '../services/list.service';

type Operation = typeof githubContract.list;

/** `github:list`: as contas do GitHub desta máquina. */
export class ListHandler implements Handler {
  readonly contract = githubContract.list;

  constructor(private readonly service: ListService) {}

  handle(): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
