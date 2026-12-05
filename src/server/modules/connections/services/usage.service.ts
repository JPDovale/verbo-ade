import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AccountUsage, Connection, Quota } from '../../../../shared/schemas/connection.schema';
import type { RegistryRepository } from '../repositories/registry.repository';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** O que dizer de uma conta cujo harness a montagem não registrou. */
function unregistered(provider: string): string {
  return `Nenhum harness registrado tem o id ${provider}.`;
}

/**
 * O uso do plano de cada conta desta máquina, perguntado ao provedor de cada uma ao mesmo tempo.
 * Uma conta que não responde (sem login, sem rede) aparece sem como saber, com o porquê.
 */
export class UsageService {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(): Promise<Result<{ accounts: AccountUsage[] }, AppError>> {
    const connections = this.registry.list();
    if (!connections.ok) return connections;
    const accounts = await Promise.all(connections.value.map((connection) => this.of(connection)));
    return ok({ accounts });
  }

  /** O uso de uma conta, com quem ela é. */
  private async of(connection: Connection): Promise<AccountUsage> {
    const who = {
      connection: connection.id,
      provider: connection.provider,
      label: connection.label,
    };
    const quota = await this.quota(connection.id);
    return { ...who, ...quota };
  }

  private async quota(id: string): Promise<Quota> {
    const account = this.accounts.execute(id);
    if (!account.ok) return { status: 'unknown', windows: [], detail: account.error.message };
    const { provider } = account.value.connection;
    const harness = this.runtimes.execute(provider);
    if (!harness) return { status: 'unknown', windows: [], detail: unregistered(provider) };
    const usage = await harness.usage(account.value.environment);
    return usage.ok ? usage.value : { status: 'unknown', windows: [], detail: usage.error.message };
  }
}
