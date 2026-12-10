import { sandboxesEvents } from '../../../../shared/contracts/sandboxes.contract';
import { pieceOf, type Piece } from '../../../../shared/kernel/cursor';
import { plain } from '../../../../shared/kernel/terminal';
import type { WaitsFor } from '../../../../shared/schemas/machine.schema';
import type { SandboxRecord, SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** O tanto de saída guardado por sandbox: passou disso, o começo vai embora. */
const KEEP = 256 * 1024;

/** Um sandbox na memória: o estado, o erro, a saída e o comando que roda nele agora. */
interface Run {
  status: SandboxStatus;
  error: string | null;
  log: string;
  /** A mesma saída como o terminal a mostra: com as cores e os movimentos dele. */
  screen: string;
  /** Quantos caracteres da saída limpa e da do terminal já foram embora (o começo cortado). */
  logDropped: number;
  screenDropped: number;
  current: Supervised | undefined;
  /** Quando alguém usou o sandbox pela última vez (em ms); sem uso desde que o servidor subiu, nada. */
  touched: number | undefined;
  /** A ordem de chegada na fila (só com `queued`). */
  queued: number;
  /** Na fila, com um limite da máquina: por que espera agora (o último motivo avisado). */
  waitsFor: WaitsFor | undefined;
  /** Subindo ou no ar: se cada porta conferida responde, pela variável. */
  health: Record<string, boolean>;
}

/** Quem quer saber de cada troca de estado (a fila do limite, para subir o próximo). */
type Watcher = (id: string, status: SandboxStatus) => void;

/** Os estados em que a saúde das portas vale: fora deles, ela é esquecida. */
const ALIVE: readonly SandboxStatus[] = ['starting', 'running'];

/**
 * Os estados de quem está subindo ou no ar, mesmo sem um comando ligado agora: os que ocupam uma vaga
 * do limite do projeto e do da máquina.
 */
const ACTIVE: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** O limite de sandboxes no ar do projeto e o da máquina (`null`: sem limite). */
export interface Limits {
  readonly project: number | null;
  readonly machine: number | null;
}

/** O estado de um sandbox que ninguém subiu desde que o servidor começou. */
const IDLE: Readonly<Run> = {
  status: 'stopped',
  error: null,
  log: '',
  screen: '',
  logDropped: 0,
  screenDropped: 0,
  current: undefined,
  touched: undefined,
  queued: 0,
  waitsFor: undefined,
  health: {},
};

/** Só o fim, até `KEEP`. */
function tail(text: string): string {
  return text.length > KEEP ? text.slice(text.length - KEEP) : text;
}

/**
 * O que os sandboxes estão fazendo agora, só na memória: a aplicação não sobrevive ao servidor (ele
 * para tudo ao sair), então todo sandbox começa parado. Também quando cada um foi usado pela última
 * vez (pelo relógio dado; sem relógio, nenhum fica ocioso) e a ordem da fila do limite.
 */
export class RunsRepository {
  private readonly runs = new Map<string, Run>();
  private readonly watchers: Watcher[] = [];
  private readonly born: number | undefined;
  private arrivals = 0;
  /** O limite de sandboxes no ar da máquina (`null`: sem limite), o da última leitura. */
  private bound: number | null = null;
  /** De onde o limite é relido (a montagem: o `machine.yaml`); sem um, nenhum limite. */
  private reader: () => number | null = () => null;
  /** Quem é avisado quando o limite relido muda (a fila do limite anda). */
  private readonly limited: (() => void)[] = [];

  /** Com o transporte, cada mudança é avisada aos clientes (`sandboxes:changed`, `sandboxes:wrote`). */
  constructor(
    private readonly clock?: ClockProvider,
    private readonly transport?: TransportProvider,
  ) {
    this.born = this.now();
  }

  status(id: string): SandboxStatus {
    return this.runs.get(id)?.status ?? 'stopped';
  }

  error(id: string): string | null {
    return this.runs.get(id)?.error ?? null;
  }

  /** Muda o estado (o erro só fica com `failed`). */
  set(id: string, status: SandboxStatus, error: string | null = null): void {
    const run = this.runOf(id);
    const changed = run.status !== status;
    run.status = status;
    run.error = status === 'failed' ? error : null;
    if (!ALIVE.includes(status)) run.health = {};
    if (status !== 'queued') run.waitsFor = undefined;
    if (status === 'queued' && changed) {
      this.arrivals += 1;
      run.queued = this.arrivals;
    }
    if (changed) for (const watcher of this.watchers) watcher(id, status);
    this.transport?.publish(sandboxesEvents.changed, { id }, id);
  }

  /** Anota se a porta da variável responde agora (só subindo ou no ar; fora disso, nada muda). */
  heal(id: string, variable: string, healthy: boolean): void {
    const run = this.runs.get(id);
    if (run === undefined || !ALIVE.includes(run.status)) return;
    if (run.health[variable] === healthy) return;
    run.health = { ...run.health, [variable]: healthy };
    this.transport?.publish(sandboxesEvents.changed, { id }, id);
  }

  /** Se cada porta conferida responde, pela variável (nada, parado ou sem conferência). */
  health(id: string): Readonly<Record<string, boolean>> {
    return this.runs.get(id)?.health ?? {};
  }

  /** Avisa `watcher` de cada troca de estado, depois de ela acontecer. */
  watch(watcher: Watcher): void {
    this.watchers.push(watcher);
  }

  /** Os sandboxes na fila, na ordem de chegada. */
  waiting(): string[] {
    return [...this.runs.entries()]
      .filter(([, run]) => run.status === 'queued')
      .toSorted(([, one], [, other]) => one.queued - other.queued)
      .map(([id]) => id);
  }

  /** De onde reler o limite de sandboxes no ar da máquina (a montagem, ao subir), já lido uma vez. */
  readMachine(reader: () => number | null): void {
    this.reader = reader;
    this.bound = reader();
  }

  /**
   * O limite de sandboxes no ar da máquina, somando todos os projetos (`null`: sem limite), relido
   * agora (quem decide se um sandbox sobe): o arquivo editado à mão, apagado ou que não vale mais vale
   * na hora. Quando ele mudou desde a última leitura, avisa quem observa, para a fila andar.
   */
  reread(): number | null {
    const limit = this.reader();
    if (limit === this.bound) return limit;
    this.bound = limit;
    for (const watcher of this.limited) watcher();
    return limit;
  }

  /** O limite de sandboxes no ar da máquina da última leitura (`null`: sem limite). */
  machine(): number | null {
    return this.bound;
  }

  /** Avisa `watcher` cada vez que o limite relido da máquina muda. */
  watchMachine(watcher: () => void): void {
    this.limited.push(watcher);
  }

  /**
   * O que barra um sandbox de subir agora: o projeto já tem o limite dele no ar (`project`), ou só a
   * máquina, somando todos os projetos (`machine`); `null`, ele cabe. As vagas da fila de testes não
   * contam (têm o próprio limite), nem ele mesmo.
   */
  barrier(record: SandboxRecord, all: readonly SandboxRecord[], limits: Limits): WaitsFor | null {
    if (record.kind === 'slot') return null;
    const up = all.filter(
      (other) =>
        other.id !== record.id && other.kind !== 'slot' && ACTIVE.includes(this.status(other.id)),
    );
    const mine = up.filter((other) => other.project === record.project);
    if (limits.project !== null && mine.length >= limits.project) return 'project';
    if (limits.machine !== null && up.length >= limits.machine) return 'machine';
    return null;
  }

  /**
   * Por que o sandbox espera na fila agora, com um limite da máquina (sem ele, nada a dizer). Um motivo
   * novo é avisado aos clientes (`sandboxes:changed`), sem tocar no estado: ninguém mais anda por ele.
   */
  wait(id: string, reason?: WaitsFor): void {
    const run = this.runs.get(id);
    if (run === undefined || run.status !== 'queued' || run.waitsFor === reason) return;
    run.waitsFor = reason;
    this.transport?.publish(sandboxesEvents.changed, { id }, id);
  }

  /** O motivo atual da espera (só na fila, com um limite da máquina). */
  reason(id: string): WaitsFor | undefined {
    return this.runs.get(id)?.waitsFor;
  }

  /** Alguém usou o sandbox agora (subiu, olhou o estado, abriu a saída ou o terminal). */
  touch(id: string): void {
    this.runOf(id).touched = this.now();
  }

  /**
   * Há quanto tempo, em ms, ninguém usa o sandbox: desde o último uso, ou desde que o servidor subiu.
   * Sem relógio, 0.
   */
  idle(id: string): number {
    const now = this.now();
    const since = this.runs.get(id)?.touched ?? this.born;
    return now === undefined || since === undefined ? 0 : now - since;
  }

  /** Acrescenta à saída (o texto limpo e o do terminal), guardando só o fim. */
  append(id: string, text: string): void {
    const run = this.runOf(id);
    const log = run.log + plain(text);
    const screen = run.screen + text;
    run.log = tail(log);
    run.screen = tail(screen);
    run.logDropped += log.length - run.log.length;
    run.screenDropped += screen.length - run.screen.length;
    this.transport?.publish(sandboxesEvents.wrote, { id }, id);
  }

  log(id: string): string {
    return this.runs.get(id)?.log ?? '';
  }

  /** A saída como um terminal a mostra, com as cores. */
  screen(id: string): string {
    return this.runs.get(id)?.screen ?? '';
  }

  /** A saída (limpa, ou `colored`) a partir de `from` (sem ele, toda a guardada). */
  piece(id: string, colored: boolean, from?: number): Piece {
    const run = this.runs.get(id);
    if (run === undefined) return pieceOf('', 0, from);
    return colored
      ? pieceOf(run.screen, run.screenDropped, from)
      : pieceOf(run.log, run.logDropped, from);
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

  /** A hora do relógio, em ms (sem relógio, ou com uma hora que não se lê, nada). */
  private now(): number | undefined {
    const now = this.clock?.now();
    if (now === undefined || !now.ok) return undefined;
    const ms = Date.parse(now.value);
    return Number.isNaN(ms) ? undefined : ms;
  }

  private runOf(id: string): Run {
    const found = this.runs.get(id);
    if (found) return found;
    const run = { ...IDLE };
    this.runs.set(id, run);
    return run;
  }
}
