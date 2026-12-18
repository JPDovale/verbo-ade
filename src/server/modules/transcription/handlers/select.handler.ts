import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { SelectService } from '../services/select.service';

type Operation = typeof transcriptionContract.select;

/** `transcription:select`: escolhe o modelo de fala que o ditado usa. */
export class SelectHandler implements Handler {
  readonly contract = transcriptionContract.select;

  constructor(private readonly service: SelectService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.model));
  }
}
