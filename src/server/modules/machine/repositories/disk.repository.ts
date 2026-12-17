import type { MachineVolume } from '../../../../shared/schemas/machine.schema';

/**
 * A última leitura dos discos da máquina (o mais cheio primeiro), só na memória: o servidor relê de 5
 * em 5 minutos, e o uso a devolve. Antes da primeira leitura, nada.
 */
export class DiskRepository {
  private volumes: readonly MachineVolume[] | null = null;

  read(): readonly MachineVolume[] | null {
    return this.volumes;
  }

  /** Troca a leitura guardada pela dada. */
  write(volumes: readonly MachineVolume[]): void {
    this.volumes = volumes;
  }
}
