import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Command } from '../../../../../shared/schemas/host.schema';
import { ServicesProvider } from '../services.provider';

const TASK = 'Verbo ADE Server';

/** A máquina: o interpretador da linha da tarefa e como rodar um comando. */
export interface TaskHost {
  /**
   * O interpretador de comandos que a tarefa abre para pôr o ambiente antes do servidor (a tarefa
   * agendada não tem ambiente próprio); a montagem diz qual.
   */
  readonly interpreter: string;
  /** Roda o programa até o fim e devolve a saída (lança quando ele falha); a montagem dá um com prazo. */
  readonly run: (file: string, args: readonly string[]) => string;
}

function quoted(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/** O serviço do Windows: uma tarefa agendada no logon, criada com o `schtasks`. */
export class WindowsTaskAdapter extends ServicesProvider {
  private readonly run: (file: string, args: readonly string[]) => string;

  constructor(private readonly host: TaskHost) {
    super();
    this.run = host.run;
  }

  override install(command: Command): Result<string, AppError> {
    return this.attempt(() => {
      const env = Object.entries(command.env).map(([key, value]) => `set "${key}=${value}" &&`);
      const line = [...env, ...[command.exec, ...command.args].map(quoted)].join(' ');
      const task = `${this.host.interpreter} /c ${line}`;
      this.run('schtasks', ['/Create', '/F', '/SC', 'ONLOGON', '/TN', TASK, '/TR', task]);
      this.run('schtasks', ['/Run', '/TN', TASK]);
      return TASK;
    });
  }

  override uninstall(): Result<string, AppError> {
    return this.attempt(() => {
      this.run('schtasks', ['/Delete', '/F', '/TN', TASK]);
      return TASK;
    });
  }

  override installed(): Result<boolean, AppError> {
    return ok(this.attempt(() => this.run('schtasks', ['/Query', '/TN', TASK])).ok);
  }

  /**
   * A tarefa agendada não reinicia o servidor e não guarda nada além da linha do comando: ela só muda
   * quando a interface a instala de novo.
   */
  override refresh(): Result<boolean, AppError> {
    return ok(false);
  }

  /** O que a ação devolve, ou a falha dela como `service-failed`. */
  private attempt(action: () => string): Result<string, AppError> {
    try {
      return ok(action());
    } catch (error) {
      return fail({
        code: 'service-failed',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
