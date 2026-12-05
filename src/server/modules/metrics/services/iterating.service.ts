import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Se a conversa da pessoa itera numa worktree, sem ser um agente com tarefa delegada: a cópia dela
 * (escolhida ao abrir o chat) ou uma que ela criou e que fica marcada desde a primeira iteração.
 */
export class IteratingService {
  constructor(private readonly runs: RunsRepository) {}

  execute(chat: Chat): boolean {
    if (chat.project === undefined || chat.parent !== undefined || chat.subagent !== undefined)
      return false;
    return chat.worktree !== undefined || this.runs.marked(chat.id);
  }
}
