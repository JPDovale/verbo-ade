import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord, SandboxUsage } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { MeterProvider, Reading } from '../../../shared/providers/meter/meter.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';

/** Nada gasto. */
const ZERO: Reading = { cpu: 0, memory: 0 };

/**
 * O quanto cada sandbox de um projeto gasta agora: a aplicação (o comando que roda nele, com tudo o
 * que ele abriu) somada aos containers dos composes dele, com a CPU em porcentagem da máquina
 * inteira (as leituras vêm por núcleo: 100% de cada um) e a memória junto da total. Lido na hora, para a interface mostrar;
 * nada fica gravado, e ler não conta como uso do sandbox. As vagas de testes ficam de fora.
 */
export class UsageService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly containers: ContainersProvider,
    private readonly meter: MeterProvider,
  ) {}

  async execute(project: string): Promise<Result<SandboxUsage[], AppError>> {
    const all = this.records.all();
    if (!all.ok) return all;
    const own = all.value.filter((record) => record.project === project && record.kind !== 'slot');
    const containers = await this.containers.usage(own.map((record) => sidecarOf(record)));
    if (!containers.ok) return containers;
    const machine = this.meter.machine();
    if (!machine.ok) return machine;
    const cores = Math.max(1, machine.value.cores);
    return ok(
      own.map((record) => {
        const docker = containers.value[sidecarOf(record)] ?? ZERO;
        const app = this.app(record);
        const cpu = Math.min(100, (docker.cpu + app.cpu) / cores);
        return {
          id: record.id,
          cpu: Math.round(cpu * 10) / 10,
          memory: Math.round(docker.memory + app.memory),
          total: Math.round(machine.value.memory),
        };
      }),
    );
  }

  /** O que a aplicação do sandbox gasta (parada, nada). */
  private app(record: SandboxRecord): Reading {
    const current = this.runs.current(record.id);
    if (current === undefined) return ZERO;
    const read = this.meter.group(current.pid);
    return read.ok ? read.value : ZERO;
  }
}
