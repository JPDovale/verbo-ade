import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { z } from 'zod';
import { background } from '../../../../../shared/kernel/background';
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

/**
 * Onde o supervisor anota os grupos que abriu (um arquivo da pasta privada) e como reconhecer um
 * processo: a identidade dele (o boot e a hora em que nasceu), que um pid reaproveitado não tem.
 */
export interface Ledger {
  readonly file: string;
  readonly identity: (pid: number) => Promise<Result<string | null, AppError>>;
}

/** O que a máquina dá ao supervisor: como parar uma árvore e o interpretador de um script sem shebang. */
export interface Machine {
  readonly tree: ProcessTree;
  /** O interpretador de um script sem shebang (a montagem diz qual). */
  readonly interpreter: string;
  /** O livro dos grupos abertos, para colher os órfãos ao subir; sem ele, nada é anotado. */
  readonly ledger?: Ledger;
}

/** Os grupos anotados: o líder e a identidade dele. */
const ledgerSchema = z.array(z.strictObject({ pid: z.number().int(), identity: z.string() }));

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
  /** Os grupos desta vida do servidor que estão rodando, com a identidade do líder (quando já se sabe). */
  private readonly live = new Map<number, string | null>();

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
    this.remember(pid);
    void exit.then(
      () => this.forget(pid),
      () => this.forget(pid),
    );
    const signal = (force: boolean): void => {
      this.machine.tree.stop(pid, force);
    };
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
        // Um pedido que falhasse no meio ainda força o grupo.
        void stop().catch(() => signal(true));
      }, limit * 1000);
      const clear = (): void => clearTimeout(deadline);
      void exit.then(clear, clear);
    }
    return ok({
      onOutput: (listener) => listeners.push(listener),
      expired: () => expiry.passed,
      stop,
      exit,
      pid,
    });
  }

  override async reap(): Promise<Result<number, AppError>> {
    const ledger = this.machine.ledger;
    if (ledger === undefined) return ok(0);
    const previous = readLedger(ledger.file);
    let reaped = 0;
    for (const { pid, identity } of previous) {
      if (this.live.has(pid)) continue;
      const now = await ledger.identity(pid);
      if (!now.ok || now.value !== identity) continue;
      const stopped = this.machine.tree.stop(pid, true);
      if (stopped.ok && stopped.value) reaped += 1;
    }
    this.persist();
    return ok(reaped);
  }

  /** Anota o grupo no livro, com a identidade do líder (que chega sem segurar quem o abriu). */
  private remember(pid: number): void {
    const ledger = this.machine.ledger;
    if (ledger === undefined) return;
    this.live.set(pid, null);
    background(
      async () => {
        const identity = await ledger.identity(pid);
        // O comando pode ter saído antes de a identidade chegar: aí não há o que anotar.
        if (!identity.ok || identity.value === null || !this.live.has(pid)) return;
        this.live.set(pid, identity.value);
        this.persist();
      },
      () => this.forget(pid),
    );
  }

  /** O grupo saiu: sai do livro. */
  private forget(pid: number): void {
    if (this.live.delete(pid)) this.persist();
  }

  /** Grava o livro com os grupos desta vida que já têm identidade (um livro que não grava fica como estava). */
  private persist(): void {
    const ledger = this.machine.ledger;
    if (ledger === undefined) return;
    const entries = [...this.live].flatMap(([pid, identity]) =>
      identity === null ? [] : [{ pid, identity }],
    );
    // Num temporário novo, renomeado por cima: a colheita nunca lê um livro pela metade.
    const temporary = `${ledger.file}.${String(process.pid)}.tmp`;
    try {
      mkdirSync(dirname(ledger.file), { recursive: true, mode: 0o700 });
      rmSync(temporary, { force: true });
      writeFileSync(temporary, `${JSON.stringify(entries)}\n`, { flag: 'wx', mode: 0o600 });
      renameSync(temporary, ledger.file);
    } catch {
      // Sem o livro, a colheita da próxima subida só não acha estes grupos.
    }
  }
}

/** Os grupos anotados por uma vida anterior; um livro que falta ou não se lê é vazio. */
function readLedger(file: string): z.infer<typeof ledgerSchema> {
  try {
    const parsed = ledgerSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}
