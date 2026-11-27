import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

/** Um agente, pelo nome do arquivo. */
export class GetService {
  constructor(private readonly definitions: DefinitionsRepository) {}

  execute(slug: string, project?: string): Result<Agent, AppError> {
    return this.definitions.read(slug, project);
  }
}
