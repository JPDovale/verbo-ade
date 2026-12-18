import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { ClosePort } from '../../commands/public.port';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

const BUSY = {
  code: 'busy',
  message: 'A tarefa ainda está trabalhando: espere ou interrompa antes de arquivar.',
};

/**
 * Arquiva o chat e os que ele delegou (a tarefa inteira), ou os desarquiva. É a vista (o chat some da
 * barra) e o fim dos comandos em background da tarefa: os de cada chat dela e os dos subagentes que
 * esses chats chamaram (em qualquer nível) são parados (o grupo inteiro) e somem. Os subagentes não
 * ganham o `archivedAt` (não estão na barra). Não arquiva o que ainda trabalha (um turno rodando; um
 * comando em background não impede).
 */
export class ArchiveService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly clock: ClockProvider,
    private readonly commands: ClosePort,
  ) {}

  execute(id: string, archived: boolean): Result<{ id: string; archived: boolean }, AppError> {
    const family = this.transcripts.family(id);
    if (!family.ok) return family;
    const ids = family.value.map((chat) => chat.id);
    const crew = archived ? this.transcripts.subagents(ids) : ok([]);
    if (!crew.ok) return crew;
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
    // Os pedidos de parar saem já; o fim de cada grupo não segura a resposta.
    if (archived) void this.commands.execute([...ids, ...crew.value]).catch(() => 0);
    return ok({ id, archived });
  }

  /** Por que a tarefa não pode ser arquivada agora (nada: pode). */
  private refusal(ids: readonly string[]): AppError | undefined {
    return ids.some((member) => this.turns.isRunning(member)) ? BUSY : undefined;
  }
}
