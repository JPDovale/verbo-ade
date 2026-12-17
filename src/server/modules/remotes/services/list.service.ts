import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Remote } from '../../../../shared/schemas/remote.schema';
import type { LinkedRepository } from '../repositories/linked.repository';

/** As máquinas remotas ligadas a esta interface, na ordem em que foram ligadas. */
export class ListService {
  constructor(private readonly linked: LinkedRepository) {}

  execute(): Result<readonly Remote[], AppError> {
    return this.linked.all();
  }
}
