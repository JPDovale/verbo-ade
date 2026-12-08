import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { StartService } from '../services/start.service';

type Operation = typeof transcriptionContract.start;

/** `transcription:start`: começa uma gravação nova. */
export class StartHandler implements Handler {
  readonly contract = transcriptionContract.start;

  constructor(private readonly service: StartService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
