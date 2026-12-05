import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { AccountsRepository } from '../repositories/accounts.repository';

/**
 * Tira uma conta da hospedagem desta máquina: o registro e a pasta dela, com o login que a
 * ferramenta da hospedagem guardou. O token continua valendo lá até a pessoa revogá-lo.
 */
export class RemoveService {
  constructor(private readonly accounts: AccountsRepository) {}

  execute(id: string): Result<{ id: string }, AppError> {
    const known = this.accounts.find(id);
    if (!known.ok) return known;
    if (known.value === null)
      return fail({ code: 'not-found', message: `Não há a conta "${id}".` });
    const removed = this.accounts.remove(id);
    if (!removed.ok) return removed;
    const discarded = this.accounts.discard(id);
    return discarded.ok ? ok({ id }) : discarded;
  }
}
