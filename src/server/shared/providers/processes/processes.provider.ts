import type {
  CommandOutput,
  CommandRunner,
  RunningCommand,
} from '../../../../shared/kernel/command';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Programas externos (os CLIs dos provedores), rodados com um ambiente exato. */
export abstract class ProcessesProvider implements CommandRunner {
  abstract run(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<Result<CommandOutput, AppError>>;

  /** Um programa interativo (um login): a saída chega aos poucos e a entrada fica aberta. */
  abstract start(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Result<RunningCommand, AppError>;
}
