import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/**
 * Um chat novo: a pasta `chats/<data>-<sufixo>/` com o `chat.md` (o runtime escolhido; o título vem
 * da primeira mensagem) e a ligação com a conta, do mesmo provedor, na pasta privada.
 */
export class CreateService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly registry: RegistryRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(input: { connection: string; runtime: Runtime }): Result<Chat, AppError> {
    const connection = this.registry.find(input.connection);
    if (!connection.ok) return connection;
    if (connection.value.provider !== input.runtime.provider)
      return fail({
        code: 'provider-mismatch',
        message: `A conta ${input.connection} é do ${connection.value.provider}, mas o chat roda no ${input.runtime.provider}.`,
      });
    const now = this.clock.now();
    if (!now.ok) return now;
    const token = this.clock.token();
    if (!token.ok) return token;
    const chat: Chat = {
      id: `${now.value.slice(0, 10)}-${token.value}`,
      title: '',
      runtime: input.runtime,
      createdAt: now.value,
    };
    const saved = this.transcripts.save(chat);
    if (!saved.ok) return saved;
    const linked = this.links.link(chat.id, connection.value.id);
    return linked.ok ? ok(chat) : linked;
  }
}
