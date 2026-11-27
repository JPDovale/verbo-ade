import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { LinksRepository } from '../repositories/links.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/** O que muda num chat aberto: como ele roda daqui em diante e, se for o caso, a conta. */
export interface Retarget {
  readonly id: string;
  readonly runtime: Runtime;
  readonly connection: string | undefined;
}

/** Os dois runtimes dizem a mesma coisa. */
function same(left: Runtime, right: Runtime): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Troca como um chat aberto roda (o modelo, o esforço, as permissões, até o provedor) e a conta dele
 * nesta máquina. A conta tem que existir e ser do provedor do runtime; trocar de provedor começa uma
 * sessão nova no outro (o histórico continua no chat, mas o modelo novo não lembra dele). Cada
 * troca fica no histórico, com como o chat rodava e como passa a rodar.
 */
export class RetargetService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: LinksRepository,
    private readonly registry: RegistryRepository,
    private readonly clock: ClockProvider,
  ) {}

  execute(change: Retarget): Result<Chat, AppError> {
    const chat = this.transcripts.read(change.id);
    if (!chat.ok) return chat;
    const linked = this.relink(change);
    if (!linked.ok) return linked;
    if (same(chat.value.runtime, change.runtime)) return chat;
    const { session, ...rest } = chat.value;
    const moved = chat.value.runtime.provider !== change.runtime.provider;
    const kept = moved || session === undefined ? {} : { session };
    const saved = this.transcripts.save({ ...rest, ...kept, runtime: change.runtime });
    if (!saved.ok) return saved;
    const at = this.clock.now();
    if (!at.ok) return at;
    const noted = this.transcripts.append(change.id, {
      type: 'retarget',
      at: at.value,
      from: chat.value.runtime,
      to: change.runtime,
    });
    return noted.ok ? saved : noted;
  }

  /** Liga a conta dada ao chat (sem conta, nada muda): ela precisa ser do provedor do runtime. */
  private relink(change: Retarget): Result<boolean, AppError> {
    if (change.connection === undefined) return ok(false);
    const connection = this.registry.find(change.connection);
    if (!connection.ok) return connection;
    if (connection.value.provider !== change.runtime.provider)
      return fail({
        code: 'provider-mismatch',
        message: `A conta ${change.connection} é do ${connection.value.provider}, mas o chat vai rodar no ${change.runtime.provider}.`,
      });
    const saved = this.links.link(change.id, connection.value.id);
    return saved.ok ? ok(true) : saved;
  }
}
