import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { MachineLimits } from '../../../../shared/schemas/machine.schema';
import type { LimitsRepository } from '../repositories/limits.repository';

/** Os limites desta máquina, somando todos os projetos (sem o arquivo, nenhum). */
export class LimitsService {
  constructor(private readonly limits: LimitsRepository) {}

  execute(): Result<MachineLimits, AppError> {
    return this.limits.read();
  }
}
