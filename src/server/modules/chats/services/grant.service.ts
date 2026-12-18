import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Approval } from '../../../../shared/schemas/approval.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { GrantsPort } from '../../approvals/public.port';

/**
 * O registro do que a pessoa aprovou numa branch, com a hora de agora: sem a hora, nada é
 * registrado. Devolve as aprovações da branch, com a nova.
 */
export class GrantService {
  constructor(
    private readonly clock: ClockProvider,
    private readonly grants: GrantsPort,
  ) {}

  execute(
    project: string,
    branch: string,
    approval: Omit<Approval, 'at'>,
  ): Result<readonly Approval[], AppError> {
    const at = this.clock.now();
    if (!at.ok) return at;
    return this.grants.add(project, branch, { ...approval, at: at.value });
  }
}
