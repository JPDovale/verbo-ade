import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BindingsRepository } from '../../connections/repositories/bindings.repository';
import type { DefinitionsRepository } from '../repositories/definitions.repository';

/** Apaga o agente e a ligação dele com uma conta nesta máquina. */
export class RemoveService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly bindings: BindingsRepository,
  ) {}

  execute(slug: string): Result<string, AppError> {
    const removed = this.definitions.remove(slug);
    if (!removed.ok) return removed;
    const released = this.bindings.bind(slug, null);
    return released.ok ? ok(slug) : released;
  }
}
