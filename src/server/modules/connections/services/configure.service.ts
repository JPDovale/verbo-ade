import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { McpsRepository } from '../repositories/mcps.repository';
import type { RegistryRepository } from '../repositories/registry.repository';

/** Troca os servidores MCP de uma conta desta máquina pelos dados. */
export class ConfigureService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly mcps: McpsRepository,
  ) {}

  execute(input: {
    id: string;
    servers: readonly McpServer[];
  }): Result<{ id: string; servers: McpServer[] }, AppError> {
    const connection = this.registry.find(input.id);
    if (!connection.ok) return connection;
    const saved = this.mcps.save(input.id, input.servers);
    return saved.ok ? ok({ id: input.id, servers: saved.value }) : saved;
  }
}
