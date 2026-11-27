import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { LoginsRepository } from '../repositories/logins.repository';

/** Entrega ao CLI o código que o provedor mostrou no fim do login. */
export class AnswerService {
  constructor(private readonly logins: LoginsRepository) {}

  execute(id: string, code: string): Result<{ id: string }, AppError> {
    const flow = this.logins.find(id);
    if (!flow) return fail({ code: 'no-login', message: 'Nenhum login em andamento nesta conta.' });
    flow.answer(code);
    return ok({ id });
  }
}
