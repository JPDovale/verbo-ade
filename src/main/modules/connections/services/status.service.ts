import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SignInStatus } from '../../../../shared/schemas/connection.schema';
import type { RegistryRepository } from '../repositories/registry.repository';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/**
 * Se a conta está conectada, segundo o CLI do provedor dela. Quando ele diz o e-mail da conta, ela
 * passa a se chamar assim (duas assinaturas do mesmo provedor deixam de ser "Assinatura" e
 * "Assinatura 2").
 */
export class StatusService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
    private readonly registry: RegistryRepository,
  ) {}

  async execute(
    id: string,
  ): Promise<Result<Omit<SignInStatus, 'email'> & { id: string }, AppError>> {
    const account = this.accounts.execute(id);
    if (!account.ok) return account;
    const status = await this.runtimes
      .execute(account.value.connection.provider)
      .status(account.value.environment);
    if (!status.ok) return status;
    const { email, ...signIn } = status.value;
    if (email !== undefined && email !== account.value.connection.label) {
      const renamed = this.registry.relabel(id, email);
      if (!renamed.ok) return renamed;
    }
    return ok({ id, ...signIn });
  }
}
