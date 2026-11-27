import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { LoginsRepository } from '../repositories/logins.repository';

/** Desiste do login da conta (o CLI é encerrado); sem login em andamento, não há o que fazer. */
export class CancelService {
  constructor(private readonly logins: LoginsRepository) {}

  execute(id: string): Result<{ id: string }, AppError> {
    const flow = this.logins.find(id);
    if (flow) {
      flow.cancel();
      this.logins.forget(id, flow);
    }
    return ok({ id });
  }
}
