import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { seatOf } from '../../../../shared/kernel/seat';
import type { Agent, Runtime } from '../../../../shared/schemas/agent.schema';
import type { Subject, Worktree } from '../../../../shared/schemas/chat.schema';
import type { BindingsRepository } from '../../connections/repositories/bindings.repository';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { CastService } from '../../projects/services/cast.service';
import type { MineService } from '../../projects/services/mine.service';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';

/** Como um chat roda: o runtime e a conta (do mesmo provedor). */
export interface Lineup {
  readonly runtime: Runtime;
  readonly connection: string;
}

/** O projeto do chat (a raiz dele), quando ele trabalha num. */
interface Placed {
  readonly project?: string | undefined;
}

/**
 * O chat novo: como ele roda e em que conta, ou com quem ele conversa (que já diz os dois) e, numa
 * tarefa delegada, o chat que delegou e a cópia de trabalho da tarefa; nos dois, o projeto em que
 * ele trabalha.
 */
export type Opening =
  | (Lineup & Placed)
  | ({
      readonly subject: Subject;
      readonly parent?: string | undefined;
      readonly worktree?: Worktree | undefined;
    } & Placed);

/**
 * Como um chat novo roda. Escolhido pela pessoa, a conta precisa existir e ser do provedor do
 * runtime. Com um agente, é o runtime dele (numa sala, o do líder), na conta ligada a ele nesta
 * máquina; sem ligação, na primeira conta do provedor dele. Num projeto, o agente e a sala são os da
 * `.verbo` dele, o runtime é o que a pessoa escolheu para o agente (senão, o padrão) e a conta é a
 * que ela escolheu em `.verbo/people/`, ou a única do provedor: com mais de uma e nenhuma escolhida,
 * o agente fica pendente e não roda.
 */
export class LineupService {
  constructor(
    private readonly plans: PlansRepository,
    private readonly bindings: BindingsRepository,
    private readonly registry: RegistryRepository,
    private readonly cast: CastService,
    private readonly mine: MineService,
  ) {}

  execute(opening: Opening): Result<Lineup, AppError> {
    if (!('subject' in opening))
      return this.chosen({ runtime: opening.runtime, connection: opening.connection });
    const agent = this.agentOf(opening.subject, opening.project);
    if (!agent.ok) return agent;
    const connection = this.connectionOf(agent.value, opening.project);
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
  private agentOf(subject: Subject, project: string | undefined): Result<Agent, AppError> {
    const slug = subject.kind === 'agent' ? ok(subject.slug) : this.leadOf(subject.slug, project);
    if (!slug.ok) return slug;
    return this.cast.execute(slug.value, project);
  }

  private leadOf(room: string, project: string | undefined): Result<string, AppError> {
    const plan = this.plans.read(room, project);
    return plan.ok ? ok(plan.value.lead) : plan;
  }

  /** A escolha de conta do agente: a da pessoa, num projeto; a desta máquina, fora dele. */
  private chosenOf(agent: string, project: string | undefined): Result<string | undefined, AppError> {
    if (project === undefined) {
      const bindings = this.bindings.all();
      return bindings.ok ? ok(bindings.value[agent]) : bindings;
    }
    const mine = this.mine.execute(project);
    return mine.ok ? ok(mine.value.accounts[agent]) : mine;
  }

  /**
   * A conta escolhida para o agente (se ainda é do provedor dele), senão a única do provedor. Com
   * mais de uma e nenhuma escolhida, fora de um projeto vai a primeira; num projeto, fica pendente.
   */
  private connectionOf(agent: Agent, project: string | undefined): Result<string, AppError> {
    const { provider } = agent.runtime;
    const chosen = this.chosenOf(agent.slug, project);
    if (!chosen.ok) return chosen;
    const connections = this.registry.list();
    if (!connections.ok) return connections;
    const seat = seatOf(provider, connections.value, chosen.value);
    if (seat.status === 'ready') return ok(seat.connection);
    if (seat.status === 'missing')
      return fail({
        code: 'no-account',
        message: `Nenhuma conta do ${provider} para conversar com ${agent.name}: conecte uma nas configurações.`,
      });
    const [first] = seat.options;
    if (project === undefined && first !== undefined) return ok(first);
    return fail({
      code: 'account-pending',
      message: `${agent.name} está pendente: você tem mais de uma conta do ${provider}. Escolha qual ele usa em Suas configurações, no projeto.`,
    });
  }
}
