import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ListService } from '../services/list.service';

type Operation = typeof sandboxesContract.list;

/** `sandboxes:list`: os sandboxes desta máquina, com o estado de cada um, e os limites por projeto. */
export class ListHandler implements Handler {
  readonly contract = sandboxesContract.list;

  constructor(private readonly service: ListService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const listed = this.service.execute();
    return Promise.resolve(listed.ok ? ok(listed.value) : listed);
  }
}
