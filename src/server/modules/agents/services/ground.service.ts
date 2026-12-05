import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ExposeService } from '../../approvals/services/expose.service';
import type { GuardService } from '../../sandboxes/services/guard.service';

/** Onde os evals rodam (o `Place` do `EvalsService`). */
interface Ground {
  readonly cwd: string;
  readonly project: string | undefined;
  readonly base: string | null;
  readonly branch?: string;
}

/**
 * O chão em que os scripts dos evals rodam: com a cópia da tarefa fora da branch dela, nenhum roda (o
 * erro da guarda diz como voltar); senão, o ambiente deles, com a base do código em `VERBO_BASE` e,
 * numa branch com aprovações da pessoa, o arquivo delas em `VERBO_APPROVALS`.
 */
export class GroundService {
  constructor(
    private readonly guard: GuardService,
    private readonly approvals?: ExposeService,
  ) {}

  async execute(place: Ground): Promise<Result<Record<string, string>, AppError>> {
    if (place.branch !== undefined) {
      const guarded = await this.guard.execute(place.cwd, place.branch);
      if (!guarded.ok) return guarded;
    }
    const base = place.base === null ? {} : { VERBO_BASE: place.base };
    return ok({ ...base, ...(await this.approvals?.execute(place.project, place.branch)) });
  }
}
