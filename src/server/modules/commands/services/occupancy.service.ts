import type { MachineOccupancy } from '../../../../shared/schemas/machine.schema';
import type { LanesRepository } from '../repositories/lanes.repository';

/**
 * Quanto o limite de comandos da máquina está ocupado, somando as filas de todos os projetos: os
 * comandos que rodam e os que esperam.
 */
export class OccupancyService {
  constructor(private readonly lanes: LanesRepository) {}

  execute(): MachineOccupancy {
    return this.lanes.occupancy();
  }
}
