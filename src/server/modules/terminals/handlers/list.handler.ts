import { terminalsContract } from '../../../../shared/contracts/terminals.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof terminalsContract.list;

/** `terminals:list`: as sessões de um sandbox. */
export class ListHandler implements Handler {
  readonly contract = terminalsContract.list;

  constructor(private readonly service: ListService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const listed = this.service.execute(input.sandbox);
    return Promise.resolve(listed.ok ? ok({ terminals: listed.value }) : listed);
  }
}
