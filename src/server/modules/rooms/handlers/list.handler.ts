import { roomsContract } from '../../../../shared/contracts/rooms.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { ListService } from '../services/list.service';

type Operation = typeof roomsContract.list;

/** `rooms:list`: as salas da pasta de configuração, as entradas inválidas dela e as revisões. */
export class ListHandler implements Handler {
  readonly contract = roomsContract.list;

  constructor(private readonly service: ListService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const plans = this.service.execute(input.project);
    return Promise.resolve(
      plans.ok
        ? ok({
            rooms: [...plans.value.rooms],
            invalid: [...plans.value.invalid],
            revisions: plans.value.revisions,
          })
        : plans,
    );
  }
}
