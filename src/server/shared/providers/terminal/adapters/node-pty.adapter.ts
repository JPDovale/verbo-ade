import { existsSync } from 'node:fs';
import { spawn } from 'node-pty';
import { isolatedEnv, SANDBOX_BLOCKED } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { fill } from '../../../../../shared/kernel/template';
import type { TerminalSize } from '../../../../../shared/schemas/terminal.schema';
import { TerminalProvider, type Shell } from '../terminal.provider';

/**
 * Cada shell num pseudo-terminal do node-pty, com o ambiente do servidor (sem o que é dele, como o
 * da aplicação de um sandbox) mais o que recebe, onde `${NOME}` vira o valor do servidor. O shell é o
 * padrão da pessoa, que a montagem acha do jeito do sistema.
 */
export class NodePtyAdapter extends TerminalProvider {
  constructor(
    private readonly baseEnv: Readonly<Record<string, string | undefined>>,
    private readonly shell: string,
  ) {
    super();
  }

  override open(
    cwd: string,
    env: Readonly<Record<string, string>>,
    size: TerminalSize,
  ): Result<Shell, AppError> {
    // Numa pasta que sumiu, o shell nasceria e morreria sem dizer por quê.
    if (!existsSync(cwd))
      return fail({ code: 'spawn-failed', message: `A pasta não existe: ${cwd}` });
    const base = isolatedEnv(this.baseEnv, SANDBOX_BLOCKED, {});
    const own = Object.entries(env).map(([name, value]) => [name, fill(value, base)]);
    try {
      const shell = this.shell;
      const child = spawn(shell, [], {
        cwd,
        env: {
          ...base,
          ...Object.fromEntries(own),
          SHELL: shell,
          TERM: 'xterm-256color',
          COLORTERM: 'truecolor',
        },
        name: 'xterm-256color',
        cols: size.cols,
        rows: size.rows,
      });
      const { promise: exit, resolve } = Promise.withResolvers<number>();
      child.onExit(({ exitCode }) => resolve(exitCode));
      const live = { ended: false };
      const ended = (): void => {
        live.ended = true;
      };
      void exit.then(ended, ended);
      return ok({
        onData: (listener) => {
          child.onData(listener);
        },
        write: (data) => {
          if (!live.ended) child.write(data);
        },
        resize: (next) => {
          if (!live.ended) child.resize(next.cols, next.rows);
        },
        // Fechar o terminal derruba o que rodava nele (o SIGHUP de sempre).
        kill: () => {
          if (!live.ended) child.kill();
        },
        exit,
      });
    } catch (cause) {
      return fail({
        code: 'spawn-failed',
        message: `Não deu para abrir o terminal: ${String(cause)}`,
      });
    }
  }
}
