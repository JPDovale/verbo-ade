import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { AppendService } from '../services/append.service';

type Operation = typeof transcriptionContract.append;

/** `transcription:append`: um pedaço do áudio de uma gravação. */
export class AppendHandler implements Handler {
  readonly contract = transcriptionContract.append;

  constructor(private readonly service: AppendService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.id, input.sequence, input.data));
  }
}
