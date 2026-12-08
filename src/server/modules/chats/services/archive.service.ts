import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

const BUSY = {
  code: 'busy',
  message: 'A tarefa ainda está trabalhando: espere ou interrompa antes de arquivar.',
};

/**
 * Arquiva o chat e os que ele delegou (a tarefa inteira), ou os desarquiva. É só a vista: o chat
 * some da barra. Não arquiva o que ainda trabalha.
 */
export class ArchiveService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(id: string, archived: boolean): Result<{ id: string; archived: boolean }, AppError> {
    const family = this.transcripts.family(id);
    if (!family.ok) return family;
    const ids = family.value.map((chat) => chat.id);
    if (archived) {
      const refused = this.refusal(ids);
      if (refused !== undefined) return fail(refused);
    }
    const now = this.clock.now();
    if (!now.ok) return now;
    for (const member of ids) {
      const saved = this.transcripts.patch(member, (chat) => {
        const { archivedAt: _archived, ...rest } = chat;
        return archived ? { ...rest, archivedAt: now.value } : rest;
      });
      if (!saved.ok) return saved;
    }
    return ok({ id, archived });
  }

  /** Por que a tarefa não pode ser arquivada agora (nada: pode). */
  private refusal(ids: readonly string[]): AppError | undefined {
    return ids.some((member) => this.turns.isRunning(member)) ? BUSY : undefined;
  }
}
