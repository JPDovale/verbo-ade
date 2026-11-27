import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent, Runtime } from '../../../../shared/schemas/agent.schema';
import type { Subject } from '../../../../shared/schemas/chat.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { BindingsRepository } from '../../connections/repositories/bindings.repository';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';

/** Como um chat roda: o runtime e a conta (do mesmo provedor). */
export interface Lineup {
  readonly runtime: Runtime;
  readonly connection: string;
}

/**
 * O chat novo: como ele roda e em que conta, ou com quem ele conversa (que já diz os dois) e, numa
 * tarefa delegada, o chat que delegou.
 */
export type Opening = Lineup | { readonly subject: Subject; readonly parent?: string };

/**
 * Como um chat novo roda. Escolhido pela pessoa, a conta precisa existir e ser do provedor do
 * runtime. Com um agente, é o runtime dele (numa sala, o do líder), na conta ligada a ele nesta
 * máquina; sem ligação, na primeira conta do provedor dele.
 */
export class LineupService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly plans: PlansRepository,
    private readonly bindings: BindingsRepository,
    private readonly registry: RegistryRepository,
  ) {}

  execute(opening: Opening): Result<Lineup, AppError> {
    if (!('subject' in opening)) return this.chosen(opening);
    const agent = this.agentOf(opening.subject);
    if (!agent.ok) return agent;
    const connection = this.connectionOf(agent.value);
    if (!connection.ok) return connection;
    return ok({ runtime: agent.value.runtime, connection: connection.value });
  }

  /** O que a pessoa escolheu, se a conta existe e é do provedor do runtime. */
  private chosen(lineup: Lineup): Result<Lineup, AppError> {
    const connection = this.registry.find(lineup.connection);
    if (!connection.ok) return connection;
    if (connection.value.provider === lineup.runtime.provider) return ok(lineup);
    return fail({
      code: 'provider-mismatch',
      message: `A conta ${lineup.connection} é do ${connection.value.provider}, mas o chat roda no ${lineup.runtime.provider}.`,
    });
  }

  /** O agente que conversa: o próprio ou, numa sala, o líder dela. */
  private agentOf(subject: Subject): Result<Agent, AppError> {
    if (subject.kind === 'agent') return this.definitions.read(subject.slug);
    const room = this.plans.read(subject.slug);
    return room.ok ? this.definitions.read(room.value.lead) : room;
  }

  /** A conta ligada ao agente (se ainda é do provedor dele), senão a primeira do provedor. */
  private connectionOf(agent: Agent): Result<string, AppError> {
    const { provider } = agent.runtime;
    const bindings = this.bindings.all();
    if (!bindings.ok) return bindings;
    const connections = this.registry.list();
    if (!connections.ok) return connections;
    const fits = connections.value.filter((connection) => connection.provider === provider);
    const bound = fits.find((connection) => connection.id === bindings.value[agent.slug]);
    const chosen = bound ?? fits[0];
    if (chosen) return ok(chosen.id);
    return fail({
      code: 'no-account',
      message: `Nenhuma conta do ${provider} para conversar com ${agent.name}: conecte uma nas configurações.`,
    });
  }
}
