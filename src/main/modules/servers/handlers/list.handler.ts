import { serversContract } from '../../../../shared/contracts/servers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof serversContract.list;

/** `servers:list`: os servidores que esta interface conhece. */
export class ListHandler implements Handler {
  readonly contract = serversContract.list;

  constructor(private readonly service: ListService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
