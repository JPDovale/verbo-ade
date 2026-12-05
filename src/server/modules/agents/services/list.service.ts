import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Finding } from '../../../../shared/schemas/settings.schema';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

export interface Catalog {
  readonly agents: Agent[];
  readonly invalid: Finding[];
  /** A revisão do arquivo de cada agente: salvar com ela recusa gravar por cima de outro. */
  readonly revisions: Record<string, string>;
}

/** Os agentes válidos da pasta de configuração, os arquivos que não são um agente e as revisões. */
export class ListService {
  constructor(private readonly definitions: DefinitionsRepository) {}

  execute(project?: string): Result<Catalog, AppError> {
    const library = this.definitions.list(project);
    if (!library.ok) return library;
    const revisions = this.definitions.revisions(project);
    if (!revisions.ok) return revisions;
    return ok({
      agents: [...library.value.agents],
      invalid: [...library.value.invalid],
      revisions: revisions.value,
    });
  }
}
