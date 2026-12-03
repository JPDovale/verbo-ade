import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism, cpus, freemem, totalmem } from 'node:os';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { MeterProvider, type Machine, type Reading } from '../meter.provider';

/** Os tiques de CPU por segundo do kernel (o `CLK_TCK` do Linux, quase sempre 100). */
const TICKS = 100;

/** Um processo como o `/proc` o mostra: o pai, o grupo, a CPU gasta até agora (em tiques) e a memória. */
interface Process {
  readonly pid: number;
  readonly parent: number;
  readonly group: number;
  readonly ticks: number;
  readonly memory: number;
}

/** A leitura anterior de um grupo: os tiques somados e quando (em ms). */
interface Sample {
  readonly ticks: number;
  readonly at: number;
}

/** O tempo de CPU somado de todos os núcleos desde que a máquina ligou, em ms: o ocupado e o total. */
interface Ticks {
  readonly busy: number;
  readonly total: number;
}

/** O tempo de CPU de todos os núcleos agora (o ocioso é o que fica fora do ocupado). */
function ticksNow(): Ticks {
  return cpus().reduce(
    (sum, { times }) => {
      const busy = times.user + times.nice + times.sys + times.irq;
      return { busy: sum.busy + busy, total: sum.total + busy + times.idle };
    },
    { busy: 0, total: 0 },
  );
}

/** O texto de um arquivo do `/proc`, ou nada (o processo saiu no meio da leitura). */
function read(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

/** O processo do `/proc/<pid>`: os campos do `stat` (depois do nome, que pode ter espaços) e o VmRSS. */
function processOf(pid: number): Process | null {
  const stat = read(`/proc/${String(pid)}/stat`);
  const status = read(`/proc/${String(pid)}/status`);
  if (stat === null || status === null) return null;
  const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  const rss = /^VmRSS:\s+(\d+) kB$/m.exec(status);
  return {
    pid,
    parent: Number(fields[1]),
    group: Number(fields[2]),
    ticks: Number(fields[11]) + Number(fields[12]),
    memory: rss?.[1] === undefined ? 0 : Number(rss[1]) * 1024,
  };
}

/** Todos os processos da máquina (sem o `/proc`, nenhum). */
function processes(): Process[] {
  let entries: string[];
  try {
    entries = readdirSync('/proc');
  } catch {
    return [];
  }
  return entries
    .filter((entry) => /^\d+$/.test(entry))
    .flatMap((entry) => processOf(Number(entry)) ?? []);
}

/** Os do grupo do líder e os descendentes dele (um filho que abriu um grupo próprio conta também). */
function membersOf(all: readonly Process[], leader: number): Process[] {
  const children = new Map<number, Process[]>();
  for (const process of all)
    children.set(process.parent, [...(children.get(process.parent) ?? []), process]);
  const members = new Map(
    all.filter((process) => process.group === leader).map((one) => [one.pid, one]),
  );
  const pending = all.filter((process) => process.pid === leader);
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    members.set(next.pid, next);
    pending.push(...(children.get(next.pid) ?? []));
  }
  return [...members.values()];
}

/**
 * Os processos pelo `/proc` do Linux: a memória é o VmRSS de cada um e a CPU, a diferença dos tiques
 * desde a leitura anterior do mesmo grupo (guardada só na memória, para a conta). Fora do Linux, sem
 * `/proc`, tudo zero. A máquina inteira vem do sistema (em qualquer um): a memória em uso é a que
 * não está disponível, e a CPU, a parte ocupada do tempo desde a leitura anterior.
 */
export class ProcAdapter extends MeterProvider {
  private readonly samples = new Map<number, Sample>();

  private whole: Ticks = { busy: 0, total: 0 };

  override group(leader: number): Result<Reading, AppError> {
    const members = membersOf(processes(), leader);
    const ticks = members.reduce((sum, member) => sum + member.ticks, 0);
    const memory = members.reduce((sum, member) => sum + member.memory, 0);
    const at = Date.now();
    const before = this.samples.get(leader);
    this.samples.set(leader, { ticks, at });
    if (members.length === 0) this.samples.delete(leader);
    const seconds = before === undefined ? 0 : (at - before.at) / 1000;
    const spent = before === undefined ? 0 : Math.max(0, ticks - before.ticks) / TICKS;
    return ok({ cpu: seconds > 0 ? (spent / seconds) * 100 : 0, memory });
  }

  override machine(): Result<Machine, AppError> {
    return ok({ cores: availableParallelism(), memory: totalmem() });
  }

  override load(): Result<Reading, AppError> {
    const now = ticksNow();
    const total = now.total - this.whole.total;
    const busy = Math.max(0, now.busy - this.whole.busy);
    this.whole = now;
    const share = total > 0 ? busy / total : 0;
    return ok({ cpu: share * 100 * availableParallelism(), memory: totalmem() - freemem() });
  }
}
