import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { RunsRepository } from '../../metrics/repositories/runs.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/** Quem sabe se a conversa da pessoa itera numa worktree (a tarefa dela é de iteração). */
type IterationsRepository = Pick<RunsRepository, 'iterates'>;

/**
 * Os chats de `~/.verbo-ade/chats`, do mais novo para o mais antigo, o que lá não é um chat válido e
 * as conversas da pessoa que iteram numa worktree (as que a pessoa marca como concluídas).
 */
export class ListService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly runs: IterationsRepository,
  ) {}

  execute(): Result<{ chats: Chat[]; invalid: Finding[]; iterating: string[] }, AppError> {
    const archive = this.transcripts.list();
    if (!archive.ok) return archive;
    const chats = [...archive.value.chats];
    return ok({
      chats,
      invalid: [...archive.value.invalid],
      iterating: chats.filter((chat) => this.runs.iterates(chat)).map((chat) => chat.id),
    });
  }
}
