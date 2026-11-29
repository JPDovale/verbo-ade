import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { TerminalSize } from '../../../../../shared/schemas/terminal.schema';
import { TerminalProvider, type Shell } from '../terminal.provider';

/** Um shell que o dublê abriu: onde, com que ambiente, o que recebeu, e como falar por ele. */
export interface Opened {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly sizes: TerminalSize[];
  readonly written: string[];
  readonly say: (data: string) => void;
  readonly finish: (code: number) => void;
  killed: boolean;
}

/** Terminais de mentira: cada um anotado em `opened`; com `broken`, nenhum abre. */
export class ScriptedMock extends TerminalProvider {
  readonly opened: Opened[] = [];

  constructor(private readonly broken = false) {
    super();
  }

  override open(
    cwd: string,
    env: Readonly<Record<string, string>>,
    size: TerminalSize,
  ): Result<Shell, AppError> {
    if (this.broken)
      return fail({ code: 'spawn-failed', message: 'Não deu para abrir o terminal.' });
    const listeners: ((data: string) => void)[] = [];
    const { promise: exit, resolve: finish } = Promise.withResolvers<number>();
    const opened: Opened = {
      cwd,
      env,
      sizes: [size],
      written: [],
      say: (data) => listeners.forEach((listener) => listener(data)),
      finish,
      killed: false,
    };
    this.opened.push(opened);
    return ok({
      onData: (listener) => listeners.push(listener),
      write: (data) => opened.written.push(data),
      resize: (next) => opened.sizes.push(next),
      kill: () => {
        opened.killed = true;
        finish(0);
      },
      exit,
    });
  }
}
