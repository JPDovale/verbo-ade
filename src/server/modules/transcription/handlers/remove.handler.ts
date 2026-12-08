import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RemoveService } from '../services/remove.service';

type Operation = typeof transcriptionContract.remove;

/** `transcription:remove`: apaga uma gravação. */
export class RemoveHandler implements Handler {
  readonly contract = transcriptionContract.remove;

  constructor(private readonly service: RemoveService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const removed = this.service.execute(input.id);
    return Promise.resolve(removed.ok ? ok({ id: removed.value }) : removed);
  }
}
