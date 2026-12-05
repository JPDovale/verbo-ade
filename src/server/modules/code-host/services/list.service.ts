import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { CodeHostAccount } from '../../../../shared/schemas/code-host.schema';
import type { AccountsRepository } from '../repositories/accounts.repository';

/** As contas da hospedagem do código desta máquina, na ordem em que foram conectadas. */
export class ListService {
  constructor(private readonly accounts: AccountsRepository) {}

  execute(): Result<{ accounts: CodeHostAccount[] }, AppError> {
    const all = this.accounts.all();
    return all.ok ? ok({ accounts: [...all.value] }) : all;
  }
}
