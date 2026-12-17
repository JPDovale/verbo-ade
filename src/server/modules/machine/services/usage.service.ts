import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { MachineUsage } from '../../../../shared/schemas/machine.schema';
import type { MeterProvider } from '../../../shared/providers/meter/meter.provider';
import type { DiskRepository } from '../repositories/disk.repository';

/**
 * O quanto a máquina gasta agora: a CPU como parte da máquina inteira (a soma dos núcleos dividida
 * por quantos são, até 100) e a memória em uso, sem passar da total; e os discos da última leitura,
 * quando já há uma.
 */
export class UsageService {
  constructor(
    private readonly meter: MeterProvider,
    private readonly disk: DiskRepository,
  ) {}

  execute(): Result<MachineUsage, AppError> {
    const machine = this.meter.machine();
    if (!machine.ok) return machine;
    const load = this.meter.load();
    if (!load.ok) return load;
    const { cores, memory } = machine.value;
    const disk = this.disk.read();
    return ok({
      cpu: Math.min(100, load.value.cpu / cores),
      cores,
      memory: { used: Math.min(memory, load.value.memory), total: memory },
      ...(disk === null ? {} : { disk: [...disk] }),
    });
  }
}
