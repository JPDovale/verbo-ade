import type { AccountsRepository } from './repositories/accounts.repository';
import type { PullsRepository } from './repositories/pulls.repository';
import type { BranchPullService } from './services/branch-pull.service';

/** As contas da hospedagem do código: a lista e a pasta de cada uma. */
export type AccountsPort = Pick<AccountsRepository, 'all' | 'home'>;

/** O pull request da branch de uma pasta, pelo que se sabe dele (consultado só quando vence). */
export type BranchPullPort = Pick<BranchPullService, 'execute'>;

/** O estado dos PRs das branches: um evento do app (abrir, push, revisar, merge) vence a branch. */
export type PullsPort = Pick<PullsRepository, 'forget'>;
