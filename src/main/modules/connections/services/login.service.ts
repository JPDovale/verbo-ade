import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { LoginsRepository } from '../repositories/logins.repository';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** Começa o login por assinatura de uma conta no CLI do provedor: devolve a página de login dele. */
export class LoginService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
    private readonly logins: LoginsRepository,
  ) {}

  async execute(
    id: string,
  ): Promise<Result<{ id: string; url: string; needsCode: boolean }, AppError>> {
    const account = this.accounts.execute(id);
    if (!account.ok) return account;
    const flow = await this.runtimes
      .execute(account.value.connection.provider)
      .login(account.value.environment);
    if (!flow.ok) return flow;
    this.logins.save(id, flow.value);
    return ok({ id, url: flow.value.url, needsCode: flow.value.needsCode });
  }
}
