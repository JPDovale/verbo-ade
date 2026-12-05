import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Room } from '../../../../shared/schemas/room.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { PlansRepository } from '../repositories/plans.repository';

/** O que está errado na sala, dado quem existe: um texto por problema. */
function problemsOf(room: Room, agents: ReadonlySet<string>): string[] {
  const members = new Set(room.members);
  const links = room.links.map((link) => `${link.from}>${link.to}:${link.kind}`);
  return [
    ...(members.size === room.members.length ? [] : ['um agente aparece duas vezes na sala']),
    ...room.members
      .filter((slug) => !agents.has(slug))
      .map((slug) => `o agente ${slug} não existe`),
    ...(members.has(room.lead) ? [] : [`o líder ${room.lead} não está na sala`]),
    ...room.links
      .filter((link) => !members.has(link.from) || !members.has(link.to))
      .map((link) => `a ligação ${link.from} → ${link.to} sai da sala`),
    ...room.links
      .filter((link) => link.from === link.to)
      .map((link) => `o agente ${link.from} não se liga a si mesmo`),
    ...(new Set(links).size === links.length ? [] : ['uma ligação aparece duas vezes']),
  ];
}

/**
 * Cria ou atualiza uma sala, se ela fecha: os agentes existem e não se repetem, o líder está na sala,
 * e cada ligação (chamar ou reportar) vai de um agente da sala para outro, sem repetir. A sala de um
 * projeto só junta agentes do projeto: ela funciona igual para quem clonar o repositório. Com a
 * `revision` da lista, uma sala mudada por outro depois dela é recusada (`stale-room`).
 */
export class SaveService {
  constructor(
    private readonly plans: PlansRepository,
    private readonly agents: DefinitionsRepository,
  ) {}

  execute(room: Room, project?: string, revision?: string): Result<Room, AppError> {
    const library = this.agents.list(project);
    if (!library.ok) return library;
    const problems = problemsOf(room, new Set(library.value.agents.map((agent) => agent.slug)));
    if (problems.length > 0)
      return fail({ code: 'invalid-room', message: `${problems.join('; ')}.` });
    return this.plans.write(room, project, revision);
  }
}
