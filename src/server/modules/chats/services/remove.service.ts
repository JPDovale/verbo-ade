import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClosePort } from '../../commands/public.port';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

/**
 * Apaga o chat inteiro (a pasta, com as imagens e as saídas) e a ligação dele com a conta, e encerra
 * os comandos em background dele e dos subagentes que ele chamou, em qualquer nível (o grupo inteiro
 * de cada um).
 */
export class RemoveService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly turns: TurnsRepository,
    private readonly commands: ClosePort,
  ) {}

  execute(id: string): Result<{ id: string }, AppError> {
    if (this.turns.isRunning(id))
      return fail({ code: 'busy', message: 'Interrompa o chat antes de apagá-lo.' });
    const crew = this.transcripts.subagents([id]);
    if (!crew.ok) return crew;
    const removed = this.transcripts.remove(id);
    if (!removed.ok) return removed;
    // Os pedidos de parar saem já; o fim de cada grupo não segura a resposta.
    void this.commands.execute([id, ...crew.value]).catch(() => 0);
    const unlinked = this.links.link(id, null);
    return unlinked.ok ? ok({ id }) : unlinked;
  }
}
