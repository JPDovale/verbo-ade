import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Terminal, TerminalSize } from '../../../../shared/schemas/terminal.schema';
import type { TerminalProvider } from '../../../shared/providers/terminal/terminal.provider';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import type { SessionsRepository } from '../repositories/sessions.repository';
import type { EnvironService } from './environ.service';

/** Abre um shell na pasta de um sandbox, com o ambiente dele. */
export class OpenService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly environ: EnvironService,
    private readonly terminals: TerminalProvider,
    private readonly sessions: SessionsRepository,
  ) {}

  execute(sandbox: string, size: TerminalSize): Result<Terminal, AppError> {
    const record = this.records.get(sandbox);
    if (!record.ok) return record;
    const env = this.environ.execute(record.value);
    if (!env.ok) return env;
    const shell = this.terminals.open(record.value.path, env.value, size);
    if (!shell.ok) return shell;
    return this.sessions.add(sandbox, shell.value);
  }
}
