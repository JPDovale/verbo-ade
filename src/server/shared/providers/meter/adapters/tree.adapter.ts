import { stat, statfs } from 'node:fs/promises';
import { availableParallelism, cpus, freemem, totalmem } from 'node:os';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ProcessRow, ProcessTree } from '../../../../../shared/kernel/process-tree';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { MeterProvider, type Machine, type Reading, type Volume } from '../meter.provider';

/** A leitura anterior de um grupo: a CPU somada (em ms) e quando (em ms). */
interface Sample {
  readonly cpu: number;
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

/** Os do grupo do líder e os descendentes dele (um filho que abriu um grupo próprio conta também). */
function membersOf(all: readonly ProcessRow[], leader: number): ProcessRow[] {
  const children = new Map<number, ProcessRow[]>();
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
 * O que gastam os processos da tabela do sistema (que a montagem escolhe): a memória de um grupo é a
 * soma da dos membros, e a CPU, a diferença da gasta desde a leitura anterior do mesmo grupo
 * (guardada só na memória, para a conta). A máquina inteira vem do Node (em qualquer sistema): a
 * memória em uso é a que não está disponível, e a CPU, a parte ocupada do tempo desde a leitura
 * anterior.
 */
export class TreeAdapter extends MeterProvider {
  private readonly samples = new Map<number, Sample>();

  private whole: Ticks = { busy: 0, total: 0 };

  constructor(
    private readonly tree: ProcessTree,
    private readonly now: () => number = () => Date.now(),
  ) {
    super();
  }

  override group(leader: number): Result<Reading, AppError> {
    const listed = this.tree.list();
    if (!listed.ok) return listed;
    const members = membersOf(listed.value, leader);
    const cpu = members.reduce((sum, member) => sum + member.cpu, 0);
    const memory = members.reduce((sum, member) => sum + member.memory, 0);
    const at = this.now();
    const before = this.samples.get(leader);
    this.samples.set(leader, { cpu, at });
    if (members.length === 0) this.samples.delete(leader);
    const seconds = before === undefined ? 0 : (at - before.at) / 1000;
    const spent = before === undefined ? 0 : Math.max(0, cpu - before.cpu) / 1000;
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

  override async volume(path: string): Promise<Result<Volume, AppError>> {
    try {
      const found = await stat(path);
      const size = await statfs(path);
      return ok({
        device: found.dev,
        used: (size.blocks - size.bfree) * size.bsize,
        free: size.bavail * size.bsize,
        total: size.blocks * size.bsize,
      });
    } catch (error) {
      return fail({
        code: 'disk-unreadable',
        message: `Não deu para ler o disco de ${path}: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
}
