import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { LeaseService } from './lease.service';
import type { PlanService } from './plan.service';

/**
 * Reserva as portas de um sandbox sem subir nada: as do plano dele (a receita e os composes), na
 * mesma fila das outras reservas. Os sandboxes de um contexto reservam todos antes de qualquer um
 * subir, e cada um sobe já sabendo as portas dos outros. Sem receita, nada a reservar.
 */
export class ReserveService {
  constructor(
    private readonly plans: PlanService,
    private readonly lease: LeaseService,
    private readonly records: RecordsRepository,
  ) {}

  async execute(id: string): Promise<Result<SandboxRecord, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const plan = this.plans.execute(record.value);
    if (!plan.ok || plan.value === null) return plan.ok ? ok(record.value) : plan;
    const { wanted, open } = plan.value;
    return await this.lease.execute(
      id,
      wanted.map((port) => port.name),
      record.value.ports,
      (picked) => this.records.put({ ...record.value, ports: picked, open }),
    );
  }
}
