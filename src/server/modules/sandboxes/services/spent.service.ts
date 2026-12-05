import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { ListService } from './list.service';
import type { UsageService } from './usage.service';

/** O consumo somado: a CPU em porcentagem da máquina, a memória e a total dela. */
export interface Spent {
  readonly cpu: number;
  readonly memory: number;
  readonly total: number;
}

/** No ar: o consumo aparece, e ocupam uma vaga do limite. */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/**
 * O quanto os sandboxes de um projeto no ar (sem as worktrees) gastam juntos agora, lido na hora e
 * não gravado: a CPU somada (no máximo a máquina inteira) e a memória somada. Sem nenhum no ar, ou
 * sem leitura deles, nada.
 */
export class SpentService {
  constructor(
    private readonly list: ListService,
    private readonly usage: UsageService,
  ) {}

  async execute(project: string): Promise<Result<Spent | null, AppError>> {
    const listed = this.list.execute();
    if (!listed.ok) return listed;
    const up = new Set(
      listed.value.sandboxes
        .filter(
          (sandbox) =>
            sandbox.project === project &&
            sandbox.kind !== 'worktree' &&
            UP.includes(sandbox.status),
        )
        .map((sandbox) => sandbox.id),
    );
    if (up.size === 0) return ok(null);
    const usage = await this.usage.execute(project);
    if (!usage.ok) return usage;
    const readings = usage.value.filter((reading) => up.has(reading.id));
    const [first] = readings;
    if (first === undefined) return ok(null);
    let cpu = 0;
    let memory = 0;
    for (const reading of readings) {
      cpu += reading.cpu;
      memory += reading.memory;
    }
    return ok({ cpu: Math.min(100, Math.round(cpu * 10) / 10), memory, total: first.total });
  }
}
