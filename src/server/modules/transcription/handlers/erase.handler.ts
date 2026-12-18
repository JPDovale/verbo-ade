import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { EraseService } from '../services/erase.service';

type Operation = typeof transcriptionContract.erase;

/** `transcription:erase`: remove os arquivos de um modelo de fala desta máquina. */
export class EraseHandler implements Handler {
  readonly contract = transcriptionContract.erase;

  constructor(private readonly service: EraseService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.model));
  }
}
