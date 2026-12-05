import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { Connection, Provider } from '../../../../shared/schemas/connection.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { SecretsProvider } from '../../../shared/providers/secrets/secrets.provider';
import type { RegistryRepository } from '../repositories/registry.repository';
import type { RuntimeService } from './runtime.service';

export type NewConnection =
  | { readonly provider: Provider; readonly label: string; readonly auth: 'subscription' }
  | {
      readonly provider: Provider;
      readonly label: string;
      readonly auth: 'api-key';
      readonly apiKey: string;
    };

/**
 * Registra uma conta (`<provedor>-<rótulo>`), cria a pasta isolada dela e, com API key, guarda a
 * chave criptografada: se a chave não puder ser guardada, a conta não fica registrada.
 */
export class AddService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly secrets: SecretsProvider,
    private readonly folders: DocumentsProvider,
    private readonly runtimes: RuntimeService,
  ) {}

  execute(input: NewConnection): Result<Connection, AppError> {
    if (!this.runtimes.execute(input.provider))
      return fail({
        code: 'unknown-harness',
        message: `Nenhum harness registrado tem o id ${input.provider}.`,
      });
    const name = slugify(input.label);
    if (name === '')
      return fail({ code: 'invalid-label', message: 'O rótulo precisa ter letras ou dígitos.' });
    const connection: Connection = {
      id: `${input.provider}-${name}`,
      provider: input.provider,
      label: input.label,
      auth: input.auth,
    };
    const added = this.registry.add(connection);
    if (!added.ok) return added;
    const saved =
      input.auth === 'api-key' ? this.secrets.save(connection.id, input.apiKey) : ok(connection.id);
    if (!saved.ok) {
      this.registry.remove(connection.id);
      return saved;
    }
    const home = this.folders.prepare(`connections/${connection.id}/home`);
    return home.ok ? ok(connection) : home;
  }
}
