import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { TuneService } from '../services/tune.service';

type Operation = typeof transcriptionContract.tune;

/** `transcription:tune`: grava os ajustes do ditado nesta máquina (valem no próximo ditado). */
export class TuneHandler implements Handler {
  readonly contract = transcriptionContract.tune;

  constructor(private readonly service: TuneService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.dictation));
  }
}
