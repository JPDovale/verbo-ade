import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { MineService } from './mine.service';

/**
 * Um agente como ele roda para a pessoa: fora de um projeto, o da pasta de configuração, como o
 * arquivo diz; num projeto, o da `.verbo` dele, com o runtime que a pessoa escolheu (em
 * `.verbo/people/`), senão o padrão do `agent.md`.
 */
export class CastService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly mine: MineService,
  ) {}

  async execute(slug: string, project?: string): Promise<Result<Agent, AppError>> {
    const agent = this.definitions.read(slug, project);
    if (!agent.ok || project === undefined) return agent;
    const mine = await this.mine.execute(project);
    if (!mine.ok) return mine;
    const runtime = mine.value.runtimes[slug];
    return ok(runtime === undefined ? agent.value : { ...agent.value, runtime });
  }
}
