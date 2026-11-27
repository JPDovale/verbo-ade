import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { SecretsProvider } from '../../../shared/providers/secrets/secrets.provider';
import type { BindingsRepository } from '../repositories/bindings.repository';
import type { RegistryRepository } from '../repositories/registry.repository';

/**
 * Remove a conta: o registro, a chave, os servidores MCP (o segredo `mcp-<id>`), a pasta isolada
 * (login e histórico) e as ligações.
 */
export class RemoveService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly secrets: SecretsProvider,
    private readonly folders: DocumentsProvider,
    private readonly bindings: BindingsRepository,
  ) {}

  execute(id: string): Result<string, AppError> {
    const removed = this.registry.remove(id);
    if (!removed.ok) return removed;
    const steps = [
      this.secrets.remove(id),
      this.secrets.remove(`mcp-${id}`),
      this.folders.remove(`connections/${id}`),
      this.bindings.release(id),
    ];
    const failed = steps.find((step) => !step.ok);
    return failed && !failed.ok ? failed : ok(id);
  }
}
