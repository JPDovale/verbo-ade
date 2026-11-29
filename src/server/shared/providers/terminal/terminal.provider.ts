import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { TerminalSize } from '../../../../shared/schemas/terminal.schema';

/** Um shell num terminal: a saída chega aos poucos e a entrada recebe o que a pessoa digita. */
export interface Shell {
  onData(listener: (data: string) => void): void;
  write(data: string): void;
  resize(size: TerminalSize): void;
  kill(): void;
  /** Termina com o shell: o código de saída. */
  readonly exit: Promise<number>;
}

/** Shells de verdade, cada um num pseudo-terminal, numa pasta e com variáveis a mais. */
export abstract class TerminalProvider {
  abstract open(
    cwd: string,
    env: Readonly<Record<string, string>>,
    size: TerminalSize,
  ): Result<Shell, AppError>;
}
