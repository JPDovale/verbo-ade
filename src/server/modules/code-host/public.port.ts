import type { AccountsRepository } from './repositories/accounts.repository';

/** As contas da hospedagem do código: a lista e a pasta de cada uma. */
export type AccountsPort = Pick<AccountsRepository, 'all' | 'home'>;
