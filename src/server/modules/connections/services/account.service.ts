import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AccountEnvironment, Connection } from '../../../../shared/schemas/connection.schema';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { SecretsProvider } from '../../../shared/providers/secrets/secrets.provider';
import type { McpsRepository } from '../repositories/mcps.repository';
import type { RegistryRepository } from '../repositories/registry.repository';

export interface Account {
  readonly connection: Connection;
  readonly environment: AccountEnvironment;
  /** A pasta em que a conta trabalha nos testes (até as sandboxes existirem). */
  readonly workspace: string;
  /** Os servidores MCP da conta (o chat dela usa todos). */
  readonly mcp: readonly McpServer[];
}

/**
 * O ambiente isolado de uma conta: a pasta dela, a de trabalho, a API key (se ela usa uma) e os
 * servidores MCP dela.
 */
export class AccountService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly secrets: SecretsProvider,
    private readonly folders: DocumentsProvider,
    private readonly mcps: McpsRepository,
  ) {}

  execute(id: string): Result<Account, AppError> {
    const connection = this.registry.find(id);
    if (!connection.ok) return connection;
    const home = this.folders.prepare(`connections/${id}/home`);
    if (!home.ok) return home;
    const workspace = this.folders.prepare(`connections/${id}/workspace`);
    if (!workspace.ok) return workspace;
    const apiKey = connection.value.auth === 'api-key' ? this.secrets.read(id) : undefined;
    if (apiKey && !apiKey.ok) return apiKey;
    const mcp = this.mcps.list(id);
    if (!mcp.ok) return mcp;
    return ok({
      connection: connection.value,
      environment: { home: home.value, apiKey: apiKey?.value },
      workspace: workspace.value,
      mcp: mcp.value,
    });
  }
}
