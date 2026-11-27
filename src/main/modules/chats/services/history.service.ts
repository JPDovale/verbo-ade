import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, ChatEvent } from '../../../../shared/schemas/chat.schema';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

export interface History {
  chat: Chat;
  events: ChatEvent[];
  connection: string | null;
  running: boolean;
}

/** O chat lido do disco: o histórico inteiro, a conta nesta máquina e se há um turno rodando. */
export class HistoryService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly turns: TurnsRepository,
  ) {}

  execute(id: string): Result<History, AppError> {
    const chat = this.transcripts.read(id);
    if (!chat.ok) return chat;
    const events = this.transcripts.events(chat.value);
    if (!events.ok) return events;
    const connection = this.links.find(id);
    if (!connection.ok) return connection;
    return ok({
      chat: chat.value,
      events: events.value,
      connection: connection.value,
      running: this.turns.isRunning(id),
    });
  }
}
