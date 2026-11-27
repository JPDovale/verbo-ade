import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { mcpServersSchema, type McpServer } from '../../../../shared/schemas/mcp.schema';
import type { SecretsProvider } from '../../../shared/providers/secrets/secrets.provider';

/** O nome do segredo com os servidores MCP de uma conta. */
function secretOf(connection: string): string {
  return `mcp-${connection}`;
}

/**
 * Os servidores MCP de cada conta, guardados criptografados pelo chaveiro do sistema como a API
 * key: as variáveis e os cabeçalhos costumam levar tokens. Sem segredo, nenhum servidor.
 */
export class McpsRepository {
  constructor(private readonly secrets: SecretsProvider) {}

  list(connection: string): Result<McpServer[], AppError> {
    const stored = this.secrets.read(secretOf(connection));
    if (!stored.ok) return stored.error.code === 'not-found' ? ok([]) : stored;
    const parsed = mcpServersSchema.safeParse(JSON.parse(stored.value));
    if (!parsed.success)
      return fail({
        code: 'invalid-mcps',
        message: `Os MCPs de ${connection}: ${describeIssues(parsed.error)}`,
      });
    return ok(parsed.data);
  }

  /** Troca os servidores da conta pelos dados (nenhum apaga o segredo). */
  save(connection: string, servers: readonly McpServer[]): Result<McpServer[], AppError> {
    const written =
      servers.length === 0
        ? this.secrets.remove(secretOf(connection))
        : this.secrets.save(secretOf(connection), JSON.stringify(servers));
    return written.ok ? ok([...servers]) : written;
  }
}
