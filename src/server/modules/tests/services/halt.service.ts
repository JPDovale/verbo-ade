import type { RunsRepository } from '../../sandboxes/repositories/runs.repository';
import type { QueueRepository } from '../repositories/queue.repository';
import type { LocateService } from './locate.service';

/**
 * Para a fila quando o servidor sai: o disco fica como está (o que rodava continua gravado rodando,
 * e volta para a fila quando o servidor subir), e os comandos que rodam nas vagas são parados,
 * para nada ficar órfão segurando portas.
 */
export class HaltService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly runs: RunsRepository,
    private readonly locate: LocateService,
  ) {}

  async execute(): Promise<string[]> {
    const running = this.queue.all().filter((run) => run.status === 'running');
    this.queue.freeze();
    await Promise.all(
      running.map(async (run) => {
        const slot = this.locate.execute(run);
        if (slot.ok && slot.value !== null) await this.runs.current(slot.value)?.stop();
      }),
    );
    return running.map((run) => run.id);
  }
}
