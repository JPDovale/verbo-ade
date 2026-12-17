import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { CancelService } from '../services/cancel.service';

type Operation = typeof transcriptionContract.cancel;

/** `transcription:cancel`: para a gravação sem transcrever, guardando o áudio. */
export class CancelHandler implements Handler {
  readonly contract = transcriptionContract.cancel;

  constructor(private readonly service: CancelService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id));
  }
}
