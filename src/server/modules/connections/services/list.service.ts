import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Connection } from '../../../../shared/schemas/connection.schema';
import type { RegistryRepository } from '../repositories/registry.repository';

/** As contas desta máquina. */
export class ListService {
  constructor(private readonly registry: RegistryRepository) {}

  execute(): Result<{ connections: Connection[] }, AppError> {
    const connections = this.registry.list();
    return connections.ok ? ok({ connections: [...connections.value] }) : connections;
  }
}
