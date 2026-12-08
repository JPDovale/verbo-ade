import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AudioService } from '../services/audio.service';

type Operation = typeof transcriptionContract.audio;

/** `transcription:audio`: o áudio de uma gravação num WAV. */
export class AudioHandler implements Handler {
  readonly contract = transcriptionContract.audio;

  constructor(private readonly service: AudioService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const audio = this.service.execute(input.id);
    return Promise.resolve(audio.ok ? ok({ data: audio.value }) : audio);
  }
}
