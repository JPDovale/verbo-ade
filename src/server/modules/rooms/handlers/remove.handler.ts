import { roomsContract } from '../../../../shared/contracts/rooms.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../../../shared/kernel/handler';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof roomsContract.remove;

/** `rooms:remove`: apaga uma sala (os agentes dela ficam). */
export class RemoveHandler implements Handler {
  readonly contract = roomsContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = this.service.execute(input.slug, input.project);
    return Promise.resolve(removed.ok ? ok({ slug: removed.value }) : removed);
  }
}
