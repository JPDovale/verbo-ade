import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { McpInventory } from '../../../../shared/schemas/mcp.schema';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** O que dizer de uma conta cujo harness a montagem não registrou. */
function unregistered(provider: string): string {
  return `Nenhum harness registrado tem o id ${provider}.`;
}

/**
 * Os servidores MCP de uma conta como o provedor dela os vê agora: o provedor sobe cada um, na conta,
 * e conta se conectou e quais ferramentas ele oferece.
 */
export class ToolsService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(id: string): Promise<Result<{ id: string; servers: McpInventory[] }, AppError>> {
    const account = this.accounts.execute(id);
    if (!account.ok) return account;
    const { provider } = account.value.connection;
    const harness = this.runtimes.execute(provider);
    if (!harness) return fail({ code: 'unknown-harness', message: unregistered(provider) });
    const servers = await harness.tools(account.value.environment, account.value.mcp);
    return servers.ok ? ok({ id, servers: servers.value }) : servers;
  }
}
