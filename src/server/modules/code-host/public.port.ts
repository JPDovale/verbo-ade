import type { AccountsRepository } from './repositories/accounts.repository';
import type { BranchPullService } from './services/branch-pull.service';

/** As contas da hospedagem do código: a lista e a pasta de cada uma. */
export type AccountsPort = Pick<AccountsRepository, 'all' | 'home'>;

/** O pull request da branch de uma pasta, lido agora. */
export type BranchPullPort = Pick<BranchPullService, 'execute'>;
