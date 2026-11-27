import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { PlansRepository } from '../repositories/plans.repository';

/** Apaga a pasta de uma sala. Os agentes dela continuam onde estão. */
export class RemoveService {
  constructor(private readonly plans: PlansRepository) {}

  execute(slug: string, project?: string): Result<string, AppError> {
    return this.plans.remove(slug, project);
  }
}
