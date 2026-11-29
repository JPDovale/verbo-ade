import { plain } from '../../../../shared/kernel/terminal';
import type { SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';

/** O tanto de saída guardado por sandbox: passou disso, o começo vai embora. */
const KEEP = 256 * 1024;

/** Um sandbox na memória: o estado, o erro, a saída e o comando que roda nele agora. */
interface Run {
  status: SandboxStatus;
  error: string | null;
  log: string;
  /** A mesma saída como o terminal a mostra: com as cores e os movimentos dele. */
  screen: string;
  current: Supervised | undefined;
}

/** Os estados de quem está subindo ou no ar, mesmo sem um comando ligado agora. */
const ACTIVE: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** O estado de um sandbox que ninguém subiu desde que o servidor começou. */
const IDLE: Readonly<Run> = {
  status: 'stopped',
  error: null,
  log: '',
  screen: '',
  current: undefined,
};

/** Só o fim, até `KEEP`. */
function tail(text: string): string {
  return text.length > KEEP ? text.slice(text.length - KEEP) : text;
}

/**
 * O que os sandboxes estão fazendo agora, só na memória: a aplicação não sobrevive ao servidor (ele
 * para tudo ao sair), então todo sandbox começa parado.
 */
export class RunsRepository {
  private readonly runs = new Map<string, Run>();

  status(id: string): SandboxStatus {
    return this.runs.get(id)?.status ?? 'stopped';
  }

  error(id: string): string | null {
    return this.runs.get(id)?.error ?? null;
  }

  /** Muda o estado (o erro só fica com `failed`). */
  set(id: string, status: SandboxStatus, error: string | null = null): void {
    const run = this.runOf(id);
    run.status = status;
    run.error = status === 'failed' ? error : null;
  }

  /** Acrescenta à saída (o texto limpo e o do terminal), guardando só o fim. */
  append(id: string, text: string): void {
    const run = this.runOf(id);
    run.log = tail(run.log + plain(text));
    run.screen = tail(run.screen + text);
  }

  log(id: string): string {
    return this.runs.get(id)?.log ?? '';
  }

  /** A saída como um terminal a mostra, com as cores. */
  screen(id: string): string {
    return this.runs.get(id)?.screen ?? '';
  }

  /** O comando que roda no sandbox agora (um passo do setup ou a aplicação). */
  bind(id: string, current: Supervised | undefined): void {
    this.runOf(id).current = current;
  }

  current(id: string): Supervised | undefined {
    return this.runs.get(id)?.current;
  }

  /** Os sandboxes com alguma coisa rodando, ou a caminho de rodar (preparando a cópia). */
  active(): string[] {
    return [...this.runs.entries()]
      .filter(([, run]) => run.current !== undefined || ACTIVE.includes(run.status))
      .map(([id]) => id);
  }

  forget(id: string): void {
    this.runs.delete(id);
  }

  private runOf(id: string): Run {
    const found = this.runs.get(id);
    if (found) return found;
    const run = { ...IDLE };
    this.runs.set(id, run);
    return run;
  }
}
