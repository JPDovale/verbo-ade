import type { MachineOccupancy } from '../../../../shared/schemas/machine.schema';
import type { QueueRepository } from '../repositories/queue.repository';

/**
 * Quanto o limite de testes da máquina está ocupado, somando todos os projetos: as execuções que
 * rodam numa vaga (a que o cache atende não ocupa uma) e as que esperam na fila.
 */
export class OccupancyService {
  constructor(private readonly queue: QueueRepository) {}

  execute(): MachineOccupancy {
    return { running: this.queue.running(), queued: this.queue.queued().length };
  }
}
