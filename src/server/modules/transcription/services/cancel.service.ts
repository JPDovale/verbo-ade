import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Recording } from '../../../../shared/schemas/transcription.schema';
import type { HeardRepository } from '../repositories/heard.repository';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/**
 * Para a gravação no ar sem transcrever: o que se ouviu dela é esquecido (o trecho que estiver com o
 * modelo volta para ninguém) e ela fica interrompida, com todo o áudio no disco, para a pessoa
 * transcrever de novo em Configurações. Uma que já estava interrompida volta como está; uma que está
 * sendo transcrita espera, e uma que já parou não se cancela.
 */
export class CancelService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly heard: HeardRepository,
  ) {}

  execute(id: string): Result<Recording, AppError> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    const recording = read.value;
    if (recording.status === 'interrupted') return ok(this.recordings.view(recording));
    if (recording.status === 'transcribing')
      return fail({
        code: 'busy',
        message: 'Essa gravação está sendo transcrita: espere terminar.',
      });
    if (recording.status !== 'recording')
      return fail({ code: 'not-recording', message: 'Essa gravação já parou de receber áudio.' });
    this.heard.discard(id);
    const saved = this.recordings.save({ ...recording, status: 'interrupted' });
    return saved.ok ? ok(this.recordings.view(saved.value)) : saved;
  }
}
