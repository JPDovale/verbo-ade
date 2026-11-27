import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { McpsRepository } from '../repositories/mcps.repository';
import type { RegistryRepository } from '../repositories/registry.repository';

/** Os servidores MCP de uma conta desta máquina. */
export class McpsService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly mcps: McpsRepository,
  ) {}

  execute(id: string): Result<{ id: string; servers: McpServer[] }, AppError> {
    const connection = this.registry.find(id);
    if (!connection.ok) return connection;
    const servers = this.mcps.list(id);
    return servers.ok ? ok({ id, servers: servers.value }) : servers;
  }
}
