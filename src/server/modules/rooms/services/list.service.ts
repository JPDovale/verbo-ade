import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Plans, PlansRepository } from '../repositories/plans.repository';

/** As salas válidas da pasta de configuração, e as entradas que não são uma sala. */
export class ListService {
  constructor(private readonly plans: PlansRepository) {}

  execute(project?: string): Result<Plans, AppError> {
    return this.plans.list(project);
  }
}
