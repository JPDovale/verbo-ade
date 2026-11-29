import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SessionsRepository } from '../repositories/sessions.repository';

/** Manda a um shell o que a pessoa digitou. */
export class WriteService {
  constructor(private readonly sessions: SessionsRepository) {}

  execute(id: string, data: string): Result<string, AppError> {
    const shell = this.sessions.shell(id);
    if (!shell) return fail({ code: 'not-found', message: 'Esse terminal não existe mais.' });
    shell.write(data);
    return ok(id);
  }
}
