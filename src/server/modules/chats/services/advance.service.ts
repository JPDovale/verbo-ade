import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/**
 * Depois que o agente manda commits seus para a branch do pull request que revisa, o commit revisado
 * passa a ser a ponta nova (o HEAD da cópia): o merge vale para ele, e a fila não o chama de novo por
 * um commit que ele mesmo fez. Grava no chat e devolve o commit.
 */
export class AdvanceService {
  constructor(
    private readonly git: GitProvider,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  async execute(chat: string, folder: string): Promise<Result<string, AppError>> {
    const head = await this.git.head(folder);
    if (!head.ok) return head;
    const commit = head.value;
    const saved = this.transcripts.patch(chat, (current) =>
      current.review === undefined
        ? current
        : { ...current, review: { ...current.review, commit } },
    );
    if (!saved.ok) return saved;
    if (saved.value.review === undefined)
      return fail({ code: 'not-reviewing', message: 'Este chat não revisa um pull request.' });
    return ok(commit);
  }
}
