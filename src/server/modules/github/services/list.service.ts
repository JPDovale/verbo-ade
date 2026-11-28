import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { GithubAccount } from '../../../../shared/schemas/github.schema';
import type { AccountsRepository } from '../repositories/accounts.repository';

/** As contas do GitHub desta máquina, na ordem em que foram conectadas. */
export class ListService {
  constructor(private readonly accounts: AccountsRepository) {}

  execute(): Result<{ accounts: GithubAccount[] }, AppError> {
    const all = this.accounts.all();
    return all.ok ? ok({ accounts: [...all.value] }) : all;
  }
}
