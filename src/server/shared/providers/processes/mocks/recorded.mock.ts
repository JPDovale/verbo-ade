import type { CommandOutput, RunningCommand } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessesProvider } from '../processes.provider';

/** Um programa rodado pelo `attach`: o que ele recebeu. */
export interface Attached {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly cwd: string;
}

/**
 * Processos de mentira: anota os programas do `attach` e devolve o código dado (sem ele, 0); com
 * `missing`, o programa não roda. O `run` e o `start` não rodam nada.
 */
export class RecordedMock extends ProcessesProvider {
  readonly attached: Attached[] = [];

  constructor(
    private readonly code = 0,
    private readonly missing = false,
  ) {
    super();
  }

  override run(command: string): Promise<Result<CommandOutput, AppError>> {
    return Promise.resolve(fail({ code: 'command-failed', message: `${command} não rodou` }));
  }

  override attach(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
    cwd: string,
  ): Promise<Result<number, AppError>> {
    this.attached.push({ command, args, env, cwd });
    if (this.missing)
      return Promise.resolve(fail({ code: 'command-failed', message: `${command} não rodou` }));
    return Promise.resolve(ok(this.code));
  }

  override start(command: string): Result<RunningCommand, AppError> {
    return fail({ code: 'command-failed', message: `${command} não rodou` });
  }
}
