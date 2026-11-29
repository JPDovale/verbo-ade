import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TerminalSize } from '../../../../shared/schemas/terminal.schema';
import type { SessionsRepository } from '../repositories/sessions.repository';

/** Diz a um shell o novo tamanho da tela. */
export class ResizeService {
  constructor(private readonly sessions: SessionsRepository) {}

  execute(id: string, size: TerminalSize): Result<string, AppError> {
    const shell = this.sessions.shell(id);
    if (!shell) return fail({ code: 'not-found', message: 'Esse terminal não existe mais.' });
    shell.resize(size);
    return ok(id);
  }
}
