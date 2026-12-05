import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Plans, PlansRepository } from '../repositories/plans.repository';

/** As salas e a revisão do arquivo de cada uma: salvar com ela recusa gravar por cima de outro. */
export interface Catalog extends Plans {
  readonly revisions: Record<string, string>;
}

/** As salas válidas da pasta de configuração, as entradas que não são uma sala e as revisões. */
export class ListService {
  constructor(private readonly plans: PlansRepository) {}

  execute(project?: string): Result<Catalog, AppError> {
    const plans = this.plans.list(project);
    if (!plans.ok) return plans;
    const revisions = this.plans.revisions(project);
    return revisions.ok ? ok({ ...plans.value, revisions: revisions.value }) : revisions;
  }
}
