import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { MachineVolume } from '../../../../shared/schemas/machine.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { MeterProvider, Volume } from '../../../shared/providers/meter/meter.provider';
import type { DiskRepository } from '../repositories/disk.repository';

/** O volume como a máquina o mostra: o tipo e os bytes, sem o dispositivo. */
function volumeOf(kind: MachineVolume['kind'], { used, free, total }: Volume): MachineVolume {
  return { kind, used, free, total };
}

/**
 * Quanto do volume está ocupado, de 0 a 1, como o `Use%` do `df`: do que quem usa pode ocupar (o
 * ocupado mais o livre para quem usa, sem os blocos reservados).
 */
function fullness(volume: MachineVolume): number {
  const usable = volume.used + volume.free;
  return usable > 0 ? volume.used / usable : 0;
}

/**
 * Lê os discos da máquina e guarda a leitura: o sistema de arquivos da pasta privada (as worktrees,
 * os sandboxes e as vagas de testes) e o da raiz dos dados dos contêineres, quando ela está em outro
 * dispositivo; o mais cheio primeiro. Sem contêineres, ou se eles não dizem a raiz, só a pasta
 * privada; sem ler a pasta privada, nada é gravado.
 */
export class DiskService {
  constructor(
    private readonly meter: MeterProvider,
    private readonly containers: ContainersProvider,
    private readonly disk: DiskRepository,
  ) {}

  async execute(folder: string): Promise<Result<readonly MachineVolume[], AppError>> {
    const own = await this.meter.volume(folder);
    if (!own.ok) return own;
    const apart = await this.apart(own.value.device);
    const volumes = [volumeOf('private', own.value), ...apart].toSorted(
      (one, other) => fullness(other) - fullness(one),
    );
    this.disk.write(volumes);
    return ok(volumes);
  }

  /** O volume dos contêineres, quando ele está noutro dispositivo que a pasta privada (senão, nenhum). */
  private async apart(device: number): Promise<MachineVolume[]> {
    const root = await this.containers.root();
    if (!root.ok || root.value === null) return [];
    const volume = await this.meter.volume(root.value);
    if (!volume.ok || volume.value.device === device) return [];
    return [volumeOf('containers', volume.value)];
  }
}
