import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import type { QueueRepository } from '../repositories/queue.repository';
import type { PumpService } from './pump.service';

/** O que a recuperação fez: as execuções que voltaram para a fila e as que ficaram canceladas. */
export interface Recovered {
  readonly requeued: readonly string[];
  readonly cancelled: readonly string[];
}

/**
 * Recupera a fila de testes quando o servidor sobe: uma execução que rodava quando ele parou volta
 * para a fila, no mesmo lugar (a foto do código dela continua presa até ela acabar), depois de os
 * containers que ela deixou na vaga caírem; uma que tinha pedido para cancelar fica cancelada. Aí a
 * fila de cada projeto anda.
 */
export class RecoverService {
  constructor(
    private readonly queue: QueueRepository,
    private readonly records: RecordsRepository,
    private readonly containers: ContainersProvider,
    private readonly pump: PumpService,
  ) {}

  async execute(): Promise<Result<Recovered, AppError>> {
    const interrupted = this.queue.all().filter((run) => run.status === 'running');
    const all = this.records.all();
    if (!all.ok) return all;
    const requeued: string[] = [];
    const cancelled: string[] = [];
    for (const run of interrupted) {
      const name = `tests-${String(run.slot)}`;
      const slot = all.value.find(
        (record) =>
          record.kind === 'slot' && record.project === run.project && record.name === name,
      );
      if (slot) await this.containers.down(sidecarOf(slot), slot.path);
      if (this.queue.cancelled(run.id)) {
        this.queue.update(run.id, { status: 'cancelled' });
        cancelled.push(run.id);
        continue;
      }
      this.queue.update(run.id, {
        status: 'queued',
        slot: null,
        started: null,
        results: [],
        error: null,
      });
      requeued.push(run.id);
    }
    for (const project of this.queue.waiting()) this.pump.execute(project);
    return ok({ requeued, cancelled });
  }
}
