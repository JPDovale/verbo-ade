import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { PlanService } from '../../sandboxes/services/plan.service';
import type { StageService } from '../../sandboxes/services/stage.service';

/**
 * O ambiente de um terminal num sandbox: o mesmo da aplicação (as variáveis da receita com as portas
 * dele e o `docker` dele à frente no PATH), sem reescrever nada na cópia (os arquivos de fora do git
 * são de quem subiu; na pasta do projeto eles só são lidos). Sem receita, o do servidor.
 */
export class EnvironService {
  constructor(
    private readonly plans: PlanService,
    private readonly stage: StageService,
  ) {}

  execute(record: SandboxRecord): Result<Record<string, string>, AppError> {
    const plan = this.plans.execute(record);
    if (!plan.ok) return plan;
    if (plan.value === null) return ok({});
    const { recipe } = plan.value;
    const copy = record.path === record.project ? recipe.copy : [];
    return this.stage.execute(record, { ...plan.value, recipe: { ...recipe, copy } });
  }
}
