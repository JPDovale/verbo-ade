import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxApp } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { PlanService } from './plan.service';

/**
 * As portas da receita de um sandbox que têm comando próprio (`ports[].run`), na ordem da receita: a
 * variável, o nome (o da receita, ou a variável) e se sobe na próxima subida (sem escolha, todas).
 * Sem receita, nenhuma.
 */
export class AppsService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly plans: PlanService,
  ) {}

  execute(id: string): Result<SandboxApp[], AppError> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const plan = this.plans.execute(record.value);
    if (!plan.ok) return plan;
    const chosen = record.value.apps;
    return ok(
      (plan.value?.recipe.ports ?? []).flatMap((port) =>
        port.run === undefined
          ? []
          : [
              {
                env: port.env,
                name: port.name ?? port.env,
                chosen: chosen === undefined || chosen.includes(port.env),
              },
            ],
      ),
    );
  }
}
