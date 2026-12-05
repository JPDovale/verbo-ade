import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';
import type { EnqueueService, Request } from './enqueue.service';
import type { LineageService } from './lineage.service';
import type { PumpService } from './pump.service';

/**
 * Pede testes: o pedido entra na fila do projeto, com a base do código da pasta, e a fila anda
 * (começa já, se há vaga livre).
 */
export class RequestService {
  constructor(
    private readonly enqueue: EnqueueService,
    private readonly pump: PumpService,
    private readonly queue: QueueRepository,
    private readonly lineage: LineageService,
  ) {}

  async execute(request: Request): Promise<Result<TestRun, AppError>> {
    const queued = await this.enqueue.execute({
      ...request,
      base: await this.lineage.execute(request.source),
    });
    if (!queued.ok) return queued;
    this.pump.execute(queued.value.project);
    return ok(this.queue.get(queued.value.id) ?? queued.value);
  }
}
