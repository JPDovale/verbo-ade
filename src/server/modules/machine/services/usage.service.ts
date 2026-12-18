import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  GPU_LIMIT,
  type MachineGpu,
  type MachineUsage,
} from '../../../../shared/schemas/machine.schema';
import type { Gpu, GpuProvider } from '../../../shared/providers/gpu/gpu.provider';
import type { MeterProvider } from '../../../shared/providers/meter/meter.provider';
import type { DiskRepository } from '../repositories/disk.repository';
import type { GpuRepository } from '../repositories/gpu.repository';

/**
 * Quanto a primeira leitura da GPU pode levar: o driver pode estar frio, e ela decide se a máquina
 * tem GPU até o servidor reiniciar.
 */
const FIRST_MS = 5_000;

/** Quanto cada leitura seguinte pode levar: ela segura a resposta do uso, que vem de 2 em 2 s. */
const AGAIN_MS = 1_000;

/** A leitura da GPU que lançou, como o erro dela (o uso nunca falha por causa da GPU). */
function thrown(error: unknown): Result<never, AppError> {
  const message = error instanceof Error ? error.message : String(error);
  return fail({ code: 'gpu-unreadable', message });
}

/** A GPU como o uso a mostra: o uso de 0 a 100 e a memória em uso sem passar da total. */
function boundedOf({ name, used, memory }: Gpu): MachineGpu {
  return {
    name,
    used: Math.min(100, Math.max(0, used)),
    memory: { used: Math.min(memory.total, Math.max(0, memory.used)), total: memory.total },
  };
}

/** As GPUs de uma leitura boa, ou `null`: sem GPU, ou a leitura que falhou. */
function foundOf(read: Result<readonly Gpu[] | null, AppError>): readonly Gpu[] | null {
  return read.ok && read.value !== null && read.value.length > 0 ? read.value : null;
}

/** As GPUs como o uso as leva: cada uma nos limites, a mais usada primeiro, até o teto do schema. */
function shownOf(gpus: readonly Gpu[]): MachineGpu[] {
  return gpus
    .map(boundedOf)
    .toSorted((one, other) => other.used - one.used)
    .slice(0, GPU_LIMIT);
}

/**
 * O quanto a máquina gasta agora: a CPU como parte da máquina inteira (a soma dos núcleos dividida
 * por quantos são, até 100) e a memória em uso, sem passar da total; os discos da última leitura,
 * quando já há uma; e as GPUs lidas agora, a mais usada primeiro, quando a máquina as tem.
 */
export class UsageService {
  constructor(
    private readonly meter: MeterProvider,
    private readonly disk: DiskRepository,
    private readonly gpu: GpuProvider,
    private readonly known: GpuRepository,
  ) {}

  async execute(): Promise<Result<MachineUsage, AppError>> {
    const machine = this.meter.machine();
    if (!machine.ok) return machine;
    const load = this.meter.load();
    if (!load.ok) return load;
    const { cores, memory } = machine.value;
    const disk = this.disk.read();
    const gpu = await this.gpus();
    return ok({
      cpu: Math.min(100, load.value.cpu / cores),
      cores,
      memory: { used: Math.min(memory, load.value.memory), total: memory },
      ...(disk === null ? {} : { disk: [...disk] }),
      ...(gpu === null ? {} : { gpu }),
    });
  }

  /**
   * As GPUs agora, ou `null` sem uma leitura boa. A primeira leitura decide se a máquina tem GPU
   * (sem GPU, ou falhando, nunca mais se lê); enquanto ela não volta, as outras não leem. Com GPU,
   * cada uso lê de novo, e uma leitura que falha só deixa a GPU de fora daquela resposta.
   */
  private async gpus(): Promise<MachineGpu[] | null> {
    const state = this.known.read();
    if (state === 'absent' || state === 'checking') return null;
    const first = state === 'unknown';
    if (first) this.known.write('checking');
    const found = foundOf(await this.gpu.read(first ? FIRST_MS : AGAIN_MS).catch(thrown));
    if (first) this.known.write(found === null ? 'absent' : 'present');
    return found === null ? null : shownOf(found);
  }
}
