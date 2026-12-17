import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof remotesContract.list;

/** `remotes:list`: as máquinas remotas guardadas no servidor desta máquina. */
export class ListHandler implements Handler {
  readonly contract = remotesContract.list;

  constructor(private readonly service: ListService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const listed = this.service.execute();
    return Promise.resolve(listed.ok ? ok({ remotes: [...listed.value] }) : listed);
  }
}
