import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Arriving, Chat, ChatEvent, Pending } from '../../../../shared/schemas/chat.schema';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';

export interface History {
  chat: Chat;
  events: ChatEvent[];
  connection: string | null;
  running: boolean;
  partial: Arriving | null;
  pending: Pending | null;
}

/** O chat lido do disco: o histórico inteiro, a conta nesta máquina, se há um turno rodando, o texto que está chegando e o pedido que espera a pessoa. */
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
      partial: this.turns.arriving(id),
      pending: this.turns.pending(id),
    });
  }
}
