import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { AuthorityService } from '../../approvals/services/authority.service';
import type { CastService } from '../../projects/services/cast.service';

/**
 * Um agente como ele trabalha num chat: como ele roda para a pessoa (o `CastService`) e, numa branch
 * em que ela aprovou itens, com essas aprovações ao fim das instruções dele, como autorização formal
 * dela (o `AuthorityService`).
 */
export class MemberService {
  constructor(
    private readonly cast: CastService,
    private readonly authority?: AuthorityService,
  ) {}

  async execute(slug: string, project?: string, branch?: string): Promise<Result<Agent, AppError>> {
    const agent = await this.cast.execute(slug, project);
    if (!agent.ok) return agent;
    const granted = (await this.authority?.execute(project, branch)) ?? null;
    if (granted === null) return agent;
    const own = agent.value.systemPrompt.trim();
    return ok({ ...agent.value, systemPrompt: own === '' ? granted : `${own}\n\n${granted}` });
  }
}
