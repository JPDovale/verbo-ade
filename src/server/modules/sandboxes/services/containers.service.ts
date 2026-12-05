import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxContainer } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import { PlanService } from './plan.service';

/**
 * Os serviços dos composes da receita de um sandbox, na ordem dos composes: os marcados para a
 * próxima subida (sem escolha, todos), os que sobem por um marcado depender deles e os que têm um
 * container no ar agora (lido na hora, no docker). Sem composes, nenhum.
 */
export class ContainersService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly plans: PlanService,
    private readonly containers: ContainersProvider,
  ) {}

  async execute(id: string): Promise<Result<SandboxContainer[], AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const plan = this.plans.execute(record.value);
    if (!plan.ok) return plan;
    const composes = plan.value?.composes ?? [];
    if (composes.length === 0) return ok([]);
    const chosen = record.value.services;
    const rising = PlanService.containersOf(composes, chosen).on;
    const running = await this.containers.running(sidecarOf(record.value));
    if (!running.ok) return running;
    return ok(
      PlanService.containersOf(composes).on.map((name) => {
        const marked = chosen === undefined || chosen.includes(name);
        return {
          name,
          chosen: marked,
          needed: !marked && rising.includes(name),
          running: running.value.includes(name),
        };
      }),
    );
  }
}
