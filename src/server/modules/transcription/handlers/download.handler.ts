import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { DownloadService } from '../services/download.service';

type Operation = typeof transcriptionContract.download;

/** `transcription:download`: começa a baixar o modelo de fala pedido (sem ele, o escolhido). */
export class DownloadHandler implements Handler {
  readonly contract = transcriptionContract.download;

  constructor(private readonly service: DownloadService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    return Promise.resolve(this.service.execute(input.model));
  }
}
