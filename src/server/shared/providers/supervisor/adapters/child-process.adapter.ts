import { spawn, type ChildProcess } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isolatedEnv, SANDBOX_BLOCKED } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ProcessTree } from '../../../../../shared/kernel/process-tree';
import { fill } from '../../../../../shared/kernel/template';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SupervisorProvider, type Supervised } from '../supervisor.provider';

/** Quanto tempo o comando tem para sair sozinho depois de pedido, antes de ser forçado. */
const GRACE_MS = 10_000;

/** A primeira linha de um script que diz quem o roda: o interpretador e os argumentos dele. */
const SHEBANG = /^#!\s*(.*)$/;

/** O que a máquina dá ao supervisor: como parar uma árvore e o interpretador de um script sem shebang. */
export interface Machine {
  readonly tree: ProcessTree;
  /** O interpretador de um script sem shebang (a montagem diz qual). */
  readonly interpreter: string;
}

/** O programa e os argumentos que rodam o script: os do shebang (o arquivo por último), senão o padrão. */
function commandOf(file: string, interpreter: string): [string, ...string[]] | null {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  const shebang = SHEBANG.exec(text.split('\n')[0] ?? '');
  const words = (shebang?.[1] ?? '').split(/\s+/).filter(Boolean);
  const [program = interpreter, ...args] = words;
  return [program, ...args, file];
}

/**
 * Cada comando num processo filho do Node (a linha, num shell; o script, pelo interpretador dele),
 * sozinho no seu grupo de processos, com o ambiente do servidor (sem o que é dele,
 * `SANDBOX_BLOCKED`) mais o que o comando recebe. Parar passa pela árvore de processos do sistema.
 */
export class ChildProcessAdapter extends SupervisorProvider {
  constructor(
    private readonly baseEnv: Readonly<Record<string, string | undefined>>,
    private readonly machine: Machine,
  ) {
    super();
  }

  /**
   * O ambiente do comando: o do servidor (sem `SANDBOX_BLOCKED`) e o dele, onde `${NOME}` vira o valor do
   * servidor (`PATH: /pasta:${PATH}` põe uma pasta à frente).
   */
  private envOf(own: Readonly<Record<string, string>>): Record<string, string> {
    const base = isolatedEnv(this.baseEnv, SANDBOX_BLOCKED, {});
    const filled = Object.entries(own).map(([name, value]) => [name, fill(value, base)]);
    return { ...base, ...Object.fromEntries(filled) };
  }

  override spawn(
    script: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError> {
    const child = spawn(script, {
      cwd,
      env: this.envOf(env),
      shell: true,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return this.supervise(child, script, limit);
  }

  override script(
    file: string,
    cwd: string,
    env: Readonly<Record<string, string>>,
    limit?: number,
  ): Result<Supervised, AppError> {
    const command = commandOf(file, this.machine.interpreter);
    if (command === null)
      return fail({ code: 'spawn-failed', message: `Não deu para ler: ${file}` });
    const [program, ...args] = command;
    const child = spawn(program, args, {
      cwd,
      env: this.envOf(env),
      detached: true,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return this.supervise(child, command.join(' '), limit);
  }

  /** O comando já aberto, sob supervisão: a saída, a parada (com o que ele abriu) e o limite de tempo. */
  private supervise(
    child: ChildProcess,
    label: string,
    limit: number | undefined,
  ): Result<Supervised, AppError> {
    // O erro de não conseguir rodar (uma pasta que sumiu) chega como evento: sem quem o ouça, ele
    // derrubaria o servidor.
    const exit = new Promise<number | null>((done) => {
      child.once('error', () => done(null));
      child.once('close', (code) => done(code));
    });
    const { pid } = child;
    if (pid === undefined)
      return fail({ code: 'spawn-failed', message: `Não deu para rodar: ${label}` });
    const listeners: ((text: string) => void)[] = [];
    const emit = (chunk: Buffer): void => {
      const text = chunk.toString();
      listeners.forEach((listener) => listener(text));
    };
    child.stdout?.on('data', emit);
    child.stderr?.on('data', emit);
    const signal = (force: boolean): void => void this.machine.tree.stop(pid, force);
    const stop = async (): Promise<void> => {
      signal(false);
      const timer = setTimeout(() => signal(true), GRACE_MS);
      await exit;
      clearTimeout(timer);
      // O comando saiu; o que ele deixou no grupo sai junto.
      signal(true);
    };
    const expiry = { passed: false };
    if (limit !== undefined) {
      const deadline = setTimeout(() => {
        expiry.passed = true;
        void stop();
      }, limit * 1000);
      void exit.then(() => clearTimeout(deadline));
    }
    return ok({
      onOutput: (listener) => listeners.push(listener),
      expired: () => expiry.passed,
      stop,
      exit,
      pid,
    });
  }
}
