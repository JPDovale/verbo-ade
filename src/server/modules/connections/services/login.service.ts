import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { LoginsRepository } from '../repositories/logins.repository';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** O que dizer de uma conta cujo harness a montagem não registrou. */
function unregistered(provider: string): string {
  return `Nenhum harness registrado tem o id ${provider}.`;
}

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
    const { provider } = account.value.connection;
    const harness = this.runtimes.execute(provider);
    if (!harness) return fail({ code: 'unknown-harness', message: unregistered(provider) });
    const flow = await harness.login(account.value.environment);
    if (!flow.ok) return flow;
    this.logins.save(id, flow.value);
    return ok({ id, url: flow.value.url, needsCode: flow.value.needsCode });
  }
}
