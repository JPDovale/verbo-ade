import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { BindingsRepository } from '../repositories/bindings.repository';
import type { RegistryRepository } from '../repositories/registry.repository';

export interface Binding {
  readonly agent: string;
  readonly connection: string | null;
}

/** Liga um agente a uma conta do mesmo provedor (ou desfaz a ligação, com `null`). */
export class BindService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly registry: RegistryRepository,
    private readonly bindings: BindingsRepository,
  ) {}

  execute(binding: Binding): Result<Binding, AppError> {
    const agent = this.definitions.read(binding.agent);
    if (!agent.ok) return agent;
    if (binding.connection !== null) {
      const connection = this.registry.find(binding.connection);
      if (!connection.ok) return connection;
      if (connection.value.provider !== agent.value.runtime.provider)
        return fail({
          code: 'provider-mismatch',
          message: `O agente ${binding.agent} roda no ${agent.value.runtime.provider}, e a conta ${binding.connection} é do ${connection.value.provider}.`,
        });
    }
    const saved = this.bindings.bind(binding.agent, binding.connection);
    return saved.ok ? ok(binding) : saved;
  }
}
