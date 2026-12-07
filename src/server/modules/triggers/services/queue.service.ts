import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { CodeHostAccount } from '../../../../shared/schemas/code-host.schema';
import type {
  CodeHostProvider,
  OpenPull,
} from '../../../shared/providers/code-host/code-host.provider';
import type { AccountsPort } from '../../code-host/public.port';

/** A vez de um pull request: ele, o repositório (`dono/nome`) e o login da conta que o revisa. */
export interface Turn {
  readonly pull: OpenPull;
  readonly repository: string;
  readonly login: string;
}

/**
 * O pull request da vez num projeto: o mais antigo aberto no repositório do `origin` dele (`null`
 * sem nenhum aberto), visto pela conta da hospedagem desta máquina que está entre as que revisam (o
 * login, sem diferença de maiúsculas). A fila anda na ordem em que eles foram abertos: o seguinte só
 * é a vez dele quando o da frente sai (merge ou fechado).
 */
export class QueueService {
  constructor(
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
  ) {}

  async execute(
    project: string,
    reviewers: readonly string[],
  ): Promise<Result<Turn | null, AppError>> {
    const account = this.reviewer(reviewers);
    if (!account.ok) return account;
    const home = this.accounts.home(account.value.id);
    if (!home.ok) return home;
    const checkout = await this.host.checkout(project);
    if (!checkout.ok) return checkout;
    const repository = this.host.repository(checkout.value.origin);
    if (!repository.ok) return repository;
    const pulls = await this.host.pulls(home.value, repository.value);
    if (!pulls.ok) return pulls;
    const [pull] = pulls.value;
    if (pull === undefined) return ok(null);
    return ok({ pull, repository: repository.value, login: account.value.login });
  }

  /** A conta desta máquina que revisa (sem uma, a fila não anda aqui). */
  private reviewer(reviewers: readonly string[]): Result<CodeHostAccount, AppError> {
    const all = this.accounts.all();
    if (!all.ok) return all;
    const wanted = new Set(reviewers.map((login) => login.toLowerCase()));
    const found = all.value.find((account) => wanted.has(account.login.toLowerCase()));
    if (found !== undefined) return ok(found);
    return fail({
      code: 'no-reviewer',
      message: `Nenhuma conta do ${this.host.descriptor.label} desta máquina revisa este projeto: conecte uma de ${reviewers.join(', ')}.`,
    });
  }
}
