import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { Room } from '../../../../shared/schemas/room.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/**
 * A quem um agente passa partes do trabalho, pelo desenho das salas: as ligações de chamada que
 * saem dele e, na sala que ele lidera, os outros agentes dela.
 */
function calleesOf(slug: string, rooms: readonly Room[]): Set<string> {
  const callees = rooms.flatMap((room) => [
    ...room.links.filter((link) => link.kind === 'call' && link.from === slug).map((l) => l.to),
    ...(room.lead === slug ? room.members : []),
  ]);
  return new Set(callees.filter((callee) => callee !== slug));
}

/**
 * Os agentes que um chat alcança (a quem ele delega e cujas conversas ele retoma): o chat da pessoa,
 * qualquer agente do lugar dele (menos o do próprio chat); um agente com uma tarefa delegada, os
 * agentes com quem as salas o ligam, menos os que já estão acima dele na cadeia de quem delegou.
 * Num projeto, os agentes e as salas são os da `.verbo` dele.
 */
export class ReachService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly plans: PlansRepository,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  execute(chat: Chat): Result<Agent[], AppError> {
    const library = this.definitions.list(chat.project);
    if (!library.ok) return library;
    const own = chat.subject?.slug;
    const agents = library.value.agents.filter((agent) => agent.slug !== own);
    if (chat.parent === undefined || own === undefined) return ok(agents);
    const plans = this.plans.list(chat.project);
    if (!plans.ok) return plans;
    const callees = calleesOf(own, plans.value.rooms);
    const chain = this.chainOf(chat);
    return ok(agents.filter((agent) => callees.has(agent.slug) && !chain.has(agent.slug)));
  }

  /** Os agentes acima do chat na cadeia de quem delegou (os chats que não se leem param a subida). */
  private chainOf(chat: Chat): Set<string> {
    const chain = new Set<string>();
    const seen = new Set<string>([chat.id]);
    let parent = chat.parent;
    while (parent !== undefined && !seen.has(parent)) {
      seen.add(parent);
      const above = this.transcripts.read(parent);
      if (!above.ok) break;
      if (above.value.subject?.kind === 'agent') chain.add(above.value.subject.slug);
      parent = above.value.parent;
    }
    return chain;
  }
}
