import { triggersContract } from '../../../../shared/contracts/triggers.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof triggersContract.list;

/** `triggers:list`: os gatilhos de um projeto (ou de todos os abertos) e os arquivos com problema. */
export class ListHandler implements Handler {
  readonly contract = triggersContract.list;

  constructor(private readonly service: ListService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const listed = this.service.execute(input.project);
    return Promise.resolve(
      listed.ok
        ? ok({ triggers: [...listed.value.triggers], invalid: [...listed.value.invalid] })
        : listed,
    );
  }
}
