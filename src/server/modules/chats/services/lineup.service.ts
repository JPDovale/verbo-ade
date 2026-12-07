import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent, Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat, Subject, Worktree } from '../../../../shared/schemas/chat.schema';
import type { SeatService } from './seat.service';
import type { RegistryPort } from '../../connections/public.port';
import type { CastPort } from '../../projects/public.port';
import type { PlansPort } from '../../rooms/public.port';

/** Como um chat roda: o runtime e a conta (do mesmo provedor). */
export interface Lineup {
  readonly runtime: Runtime;
  readonly connection: string;
}

/** O projeto do chat (a raiz dele), quando ele trabalha num, e a cópia em que ele trabalha. */
interface Placed {
  readonly project?: string | undefined;
  readonly worktree?: Worktree | undefined;
}

/**
 * O chat novo: como ele roda e em que conta, ou com quem ele conversa (que já diz os dois) e, numa
 * tarefa delegada, o chat que delegou; nos dois, o projeto em que ele trabalha e a cópia, se há uma.
 * Um subagente escolhe o runtime e a conta, e guarda quem o chamou.
 */
export type Opening =
  | (Lineup &
      Placed & {
        /** Um subagente: quem o chamou e o rótulo da parte dele. */
        readonly subagent?: Chat['subagent'];
      })
  | ({
      readonly subject: Subject;
      readonly parent?: string | undefined;
      /** O pull request que o chat revisa (o de uma execução do gatilho dos pull requests). */
      readonly review?: Chat['review'];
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
    private readonly plans: PlansPort,
    private readonly registry: RegistryPort,
    private readonly cast: CastPort,
    private readonly seats: SeatService,
  ) {}

  async execute(opening: Opening): Promise<Result<Lineup, AppError>> {
    if (!('subject' in opening))
      return this.chosen({ runtime: opening.runtime, connection: opening.connection });
    const agent = await this.agentOf(opening.subject, opening.project);
    if (!agent.ok) return agent;
    const connection = await this.seats.execute(agent.value, opening.project);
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
  private async agentOf(
    subject: Subject,
    project: string | undefined,
  ): Promise<Result<Agent, AppError>> {
    const slug = subject.kind === 'agent' ? ok(subject.slug) : this.leadOf(subject.slug, project);
    if (!slug.ok) return slug;
    return await this.cast.execute(slug.value, project);
  }

  private leadOf(room: string, project: string | undefined): Result<string, AppError> {
    const plan = this.plans.read(room, project);
    return plan.ok ? ok(plan.value.lead) : plan;
  }
}
