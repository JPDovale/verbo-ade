import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AccountEnvironment, Connection } from '../../../../shared/schemas/connection.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { SecretsProvider } from '../../../shared/providers/secrets/secrets.provider';
import type { RegistryRepository } from '../repositories/registry.repository';

export interface Account {
  readonly connection: Connection;
  readonly environment: AccountEnvironment;
  /** A pasta em que a conta trabalha nos testes (até as sandboxes existirem). */
  readonly workspace: string;
}

/** O ambiente isolado de uma conta: a pasta dela, a de trabalho e a API key (se ela usa uma). */
export class AccountService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly secrets: SecretsProvider,
    private readonly folders: DocumentsProvider,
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
    return ok({
      connection: connection.value,
      environment: { home: home.value, apiKey: apiKey?.value },
      workspace: workspace.value,
    });
  }
}
