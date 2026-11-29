import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SessionsRepository } from '../repositories/sessions.repository';

/** Fecha uma sessão (já fechada, nada muda): o shell e o que ele rodava saem. */
export class CloseService {
  constructor(private readonly sessions: SessionsRepository) {}

  execute(id: string): Result<string, AppError> {
    this.sessions.remove(id)?.kill();
    return ok(id);
  }
}
