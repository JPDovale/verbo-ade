import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

/** Os scripts dos evals de um agente: a pasta `evals/` dele, arquivo por arquivo. */
export class ScriptsService {
  constructor(private readonly definitions: DefinitionsRepository) {}

  execute(slug: string, project?: string): Result<{ scripts: Record<string, string> }, AppError> {
    const agent = this.definitions.read(slug, project);
    if (!agent.ok) return agent;
    const scripts = this.definitions.scripts(slug, project);
    return scripts.ok ? ok({ scripts: scripts.value }) : scripts;
  }
}
