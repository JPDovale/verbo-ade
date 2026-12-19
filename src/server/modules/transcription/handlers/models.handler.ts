import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ModelsService } from '../services/models.service';

type Operation = typeof transcriptionContract.models;

/** `transcription:models`: os modelos de fala, cada um com o estado dele, e o escolhido. */
export class ModelsHandler implements Handler {
  readonly contract = transcriptionContract.models;

  constructor(private readonly service: ModelsService) {}

  handle(_input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute());
  }
}
