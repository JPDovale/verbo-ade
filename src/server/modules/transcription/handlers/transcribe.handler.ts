import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { TranscribeService } from '../services/transcribe.service';

type Operation = typeof transcriptionContract.transcribe;

/** `transcription:transcribe`: transcreve uma gravação com o áudio que chegou. */
export class TranscribeHandler implements Handler {
  readonly contract = transcriptionContract.transcribe;

  constructor(private readonly service: TranscribeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return this.service.execute(input.id);
  }
}
