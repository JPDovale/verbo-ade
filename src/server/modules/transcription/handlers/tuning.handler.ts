import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { TuningService } from '../services/tuning.service';

type Operation = typeof transcriptionContract.tuning;

/** `transcription:tuning`: os ajustes do ditado nesta máquina, com os padrões e os núcleos. */
export class TuningHandler implements Handler {
  readonly contract = transcriptionContract.tuning;

  constructor(private readonly service: TuningService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
