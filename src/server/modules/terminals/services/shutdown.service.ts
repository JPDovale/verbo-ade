import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SessionsRepository } from '../repositories/sessions.repository';

/** Fecha todas as sessões quando o servidor sai, para nenhum shell ficar órfão. */
export class ShutdownService {
  constructor(private readonly sessions: SessionsRepository) {}

  execute(): Result<number, AppError> {
    const open = this.sessions.list();
    for (const terminal of open) this.sessions.remove(terminal.id)?.kill();
    return ok(open.length);
  }
}
