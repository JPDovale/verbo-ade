import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

/**
 * Abandona a tarefa do chat: a pessoa decidiu não seguir com ela. O chat fica marcado como
 * abandonado (encerrado, mas não concluído) e o que ainda roda nele ou nos que ele delegou é
 * interrompido. Retomar tira a marca (uma mensagem nova ao chat também tira).
 */
export class AbandonService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(id: string, abandoned: boolean): Result<{ id: string; abandoned: boolean }, AppError> {
    const family = this.transcripts.family(id);
    if (!family.ok) return family;
    const now = this.clock.now();
    if (!now.ok) return now;
    const saved = this.transcripts.patch(id, (chat) => {
      const { abandonedAt: _abandoned, ...rest } = chat;
      return abandoned ? { ...rest, abandonedAt: now.value } : rest;
    });
    if (!saved.ok) return saved;
    if (abandoned) family.value.forEach((chat) => this.turns.stop(chat.id));
    return ok({ id, abandoned });
  }
}
