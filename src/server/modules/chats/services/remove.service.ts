import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

/** Apaga o chat inteiro (a pasta, com as imagens e as saídas) e a ligação dele com a conta. */
export class RemoveService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly turns: TurnsRepository,
  ) {}

  execute(id: string): Result<{ id: string }, AppError> {
    if (this.turns.isRunning(id))
      return fail({ code: 'busy', message: 'Interrompa o chat antes de apagá-lo.' });
    const removed = this.transcripts.remove(id);
    if (!removed.ok) return removed;
    const unlinked = this.links.link(id, null);
    return unlinked.ok ? ok({ id }) : unlinked;
  }
}
