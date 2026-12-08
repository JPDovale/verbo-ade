import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { Tokens } from '../../../../shared/schemas/tokens.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { EntriesRepository } from '../repositories/entries.repository';

/**
 * Grava o consumo de um turno no uso desta máquina: a conta que rodou, o agente do chat (nenhum num
 * chat livre ou numa sala), o modelo, o projeto e os tokens.
 */
export class RecordService {
  constructor(
    private readonly entries: EntriesRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(chat: Chat, connection: Connection, tokens: Tokens): Result<string, AppError> {
    const at = this.clock.now();
    if (!at.ok) return at;
    return this.entries.append({
      at: at.value,
      connection: connection.id,
      provider: connection.provider,
      label: connection.label,
      agent: chat.subject?.kind === 'agent' ? chat.subject.slug : null,
      model: chat.runtime.model,
      project: chat.project ?? null,
      tokens,
    });
  }
}
