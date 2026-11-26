import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SignInStatus } from '../../../../shared/schemas/connection.schema';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** Se a conta está conectada, segundo o CLI do provedor dela. */
export class StatusService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(id: string): Promise<Result<SignInStatus & { id: string }, AppError>> {
    const account = this.accounts.execute(id);
    if (!account.ok) return account;
    const status = await this.runtimes
      .execute(account.value.connection.provider)
      .status(account.value.environment);
    return status.ok ? ok({ id, ...status.value }) : status;
  }
}
