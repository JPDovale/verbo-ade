import type { CommandOutput, RunningCommand } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessesProvider } from '../processes.provider';

/** Um programa rodado pelo `run` ou pelo `start`: o que ele recebeu. */
export interface Started {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/**
 * Como um programa termina, pelo nome (o fim do caminho): a saída dada, o erro (não rodou), ou
 * `hang`, nunca (até `kill`, que o termina com o código 137).
 */
export type Ending = CommandOutput | AppError | 'hang';

/** O que acontece quando um programa roda (antes de ele terminar): o efeito que ele teria. */
export type Effect = (started: Started) => void;

const DONE: CommandOutput = { code: 0, stdout: '', stderr: '' };

/** O fim de um programa que ainda não tem como terminar. */
function idle(): void {
  // Nada a fazer: a promessa do fim ainda não existe.
}

/** O programa terminou (com um código de saída), e não deixou de rodar (um erro). */
function ended(ending: CommandOutput | AppError): ending is CommandOutput {
  return typeof ending.code === 'number';
}

/**
 * Processos de mentira com um roteiro: cada programa (pelo nome) termina como a spec disse (sem
 * nada, com 0); `effects` faz o que ele faria (o `tar` pondo os arquivos na pasta). Anota o que rodou
 * e quantos foram parados.
 */
export class ScriptedMock extends ProcessesProvider {
  readonly started: Started[] = [];
  killed = 0;

  constructor(
    private readonly endings: Readonly<Record<string, Ending>> = {},
    private readonly effects: Readonly<Record<string, Effect>> = {},
  ) {
    super();
  }

  override run(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<Result<CommandOutput, AppError>> {
    const running = this.start(command, args, env);
    return running.ok ? running.value.exit : Promise.resolve(running);
  }

  override attach(command: string): Promise<Result<number, AppError>> {
    return Promise.resolve(fail({ code: 'command-failed', message: `${command} não rodou` }));
  }

  override start(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Result<RunningCommand, AppError> {
    const started = { command, args, env };
    this.started.push(started);
    const name = command.split('/').at(-1) ?? command;
    const ending = this.endings[name] ?? DONE;
    if (ending !== 'hang' && !ended(ending)) return fail(ending);
    this.effects[name]?.(started);
    let finish: (output: CommandOutput) => void = idle;
    const exit = new Promise<Result<CommandOutput, AppError>>((done) => {
      finish = (output) => done(ok(output));
    });
    if (ending !== 'hang') finish(ending);
    return ok({
      onOutput: () => {},
      write: () => {},
      kill: () => {
        this.killed += 1;
        finish({ code: 137, stdout: '', stderr: '' });
      },
      exit,
    });
  }
}
