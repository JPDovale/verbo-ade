import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

/** Cria ou atualiza o arquivo de um agente (na pasta de configuração ou na `.verbo` do projeto). */
export class SaveService {
  constructor(private readonly definitions: DefinitionsRepository) {}

  execute(agent: Agent, project?: string): Result<Agent, AppError> {
    return this.definitions.write(agent, project);
  }
}
