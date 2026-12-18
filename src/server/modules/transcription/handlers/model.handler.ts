import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ModelService } from '../services/model.service';

type Operation = typeof transcriptionContract.model;

/** `transcription:model`: o modelo de fala escolhido nesta máquina. */
export class ModelHandler implements Handler {
  readonly contract = transcriptionContract.model;

  constructor(private readonly service: ModelService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
