import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BindingsRepository } from '../../connections/repositories/bindings.repository';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

/**
 * Apaga o agente e a ligação dele com uma conta nesta máquina. O de um projeto sai da `.verbo` (as
 * ligações são dos agentes da pasta de configuração).
 */
export class RemoveService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly bindings: BindingsRepository,
  ) {}

  execute(slug: string, project?: string): Result<string, AppError> {
    const removed = this.definitions.remove(slug, project);
    if (!removed.ok) return removed;
    if (project !== undefined) return ok(slug);
    const released = this.bindings.bind(slug, null);
    return released.ok ? ok(slug) : released;
  }
}
