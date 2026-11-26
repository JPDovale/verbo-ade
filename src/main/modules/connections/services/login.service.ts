import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** O login por assinatura de uma conta, no CLI do provedor dela (dentro da pasta isolada). */
export class LoginService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(id: string): Promise<Result<{ id: string; detail: string }, AppError>> {
    const account = this.accounts.execute(id);
    if (!account.ok) return account;
    const detail = await this.runtimes
      .execute(account.value.connection.provider)
      .login(account.value.environment);
    return detail.ok ? ok({ id, detail: detail.value }) : detail;
  }
}
