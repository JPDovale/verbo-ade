import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GithubProvider } from '../../../shared/providers/github/github.provider';
import type { AccountsRepository } from '../repositories/accounts.repository';
import type { FlowsRepository } from '../repositories/flows.repository';

/** O login que começou: a conta, a página do GitHub e o código que a pessoa digita nela. */
export interface Started {
  readonly id: string;
  readonly url: string;
  readonly code: string;
}

/**
 * Começa o login de uma conta do GitHub pelo `gh`, na pasta dela: sem id, uma conta nova (`github-…`,
 * que só fica registrada quando o login termina bem); com ele, entra de novo numa conta que já
 * existe. Se o login nem começa, a pasta de uma conta nova some.
 */
export class LoginService {
  constructor(
    private readonly accounts: AccountsRepository,
    private readonly github: GithubProvider,
    private readonly flows: FlowsRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(id?: string): Promise<Result<Started, AppError>> {
    const account = this.idOf(id);
    if (!account.ok) return account;
    const home = this.accounts.home(account.value);
    if (!home.ok) return home;
    const flow = await this.github.login(home.value);
    if (!flow.ok) {
      if (id === undefined) this.accounts.discard(account.value);
      return flow;
    }
    this.flows.save(account.value, flow.value);
    return ok({ id: account.value, url: flow.value.url, code: flow.value.code });
  }

  /** A conta do login: a dada, se ela existe, ou uma nova. */
  private idOf(id: string | undefined): Result<string, AppError> {
    if (id === undefined) {
      const token = this.clock.token();
      return token.ok ? ok(`github-${token.value}`) : token;
    }
    const known = this.accounts.find(id);
    if (!known.ok) return known;
    if (known.value === null)
      return fail({ code: 'not-found', message: `Não há conta do GitHub "${id}".` });
    return ok(id);
  }
}
