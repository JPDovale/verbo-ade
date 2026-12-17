import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Recording } from '../../../../shared/schemas/transcription.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RecordingsRepository } from '../repositories/recordings.repository';
import type { InterruptService } from './interrupt.service';
import type { PreloadService } from './preload.service';

/**
 * Começa uma gravação nova, ainda sem áudio. Uma que ainda estava gravando (o app fechou no meio)
 * fica interrompida antes: o áudio dela continua guardado para transcrever depois, e o que se ouviu
 * dela durante a gravação é esquecido. Com o modelo pronto, ele começa a carregar em segundo plano,
 * para a transcrição não esperar por ele; a gravação começa sem esperar o carregamento.
 */
export class StartService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly interrupt: InterruptService,
    private readonly clock: ClockProvider,
    private readonly preload: PreloadService,
  ) {}

  execute(): Result<Recording, AppError> {
    const interrupted = this.interrupt.execute(['recording']);
    if (!interrupted.ok) return interrupted;
    const token = this.clock.token();
    if (!token.ok) return token;
    const now = this.clock.now();
    if (!now.ok) return now;
    const saved = this.recordings.save({
      version: 1,
      id: `rec-${token.value}`,
      startedAt: now.value,
      seconds: 0,
      status: 'recording',
      text: '',
      error: null,
    });
    if (!saved.ok) return saved;
    this.preload.execute();
    return ok(this.recordings.view(saved.value));
  }
}
