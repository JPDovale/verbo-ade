import type { AppError } from '../../../../shared/kernel/error';
import { pcmBytes, pcmSeconds } from '../../../../shared/kernel/pcm';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { SAMPLE_RATE, type Recording } from '../../../../shared/schemas/transcription.schema';
import type { RecordingsRepository } from '../repositories/recordings.repository';
import type { ListenService } from './listen.service';

/**
 * Guarda um pedaço do áudio de uma gravação no disco, na hora, e soma os segundos dele. Só uma
 * gravação que ainda grava (ou que foi interrompida enquanto o pedaço vinha) recebe áudio. O pedaço
 * gravado vai também para quem ouve a gravação no ar (o que não se gravou, não).
 */
export class AppendService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly listen: ListenService,
  ) {}

  execute(id: string, sequence: number, data: string): Result<Recording, AppError> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    const recording = read.value;
    if (recording.status !== 'recording' && recording.status !== 'interrupted')
      return fail({ code: 'not-recording', message: 'Essa gravação já parou de receber áudio.' });
    const added = this.recordings.addChunk(id, sequence, data);
    if (!added.ok) return added;
    const seconds = recording.seconds + pcmSeconds(pcmBytes(data), SAMPLE_RATE);
    const saved = this.recordings.save({ ...recording, seconds });
    if (!saved.ok) return saved;
    this.listen.execute(id, sequence, data);
    return ok(this.recordings.view(saved.value));
  }
}
