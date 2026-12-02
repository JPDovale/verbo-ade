import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { PlanService } from './plan.service';

/** As variáveis das portas com comando próprio da receita. */
function knownOf(recipe: Recipe | undefined): string[] {
  return (recipe?.ports ?? []).flatMap((port) => (port.run === undefined ? [] : [port.env]));
}

/** Por que a escolha não vale: uma porta sem comando próprio, ou nenhuma sem `run` geral. */
function refusalOf(
  unique: readonly string[],
  known: readonly string[],
  recipe: Recipe | undefined,
): AppError | null {
  const unknown = unique.filter((env) => !known.includes(env));
  if (unknown.length > 0 && known.length === 0)
    return {
      code: 'unknown-app',
      message:
        'Nenhuma porta da receita tem comando próprio (run em ports: de .verbo/sandbox.yaml): não há o que escolher.',
    };
  if (unknown.length > 0)
    return {
      code: 'unknown-app',
      message: `${unknown.join(', ')}: não é uma porta com comando próprio. As que têm: ${known.join(', ')}.`,
    };
  if (unique.length === 0 && recipe?.run === undefined)
    return {
      code: 'no-app',
      message: 'Marque pelo menos uma: a receita não tem run, e sem nenhuma nada subiria.',
    };
  return null;
}

/**
 * Grava quais portas com comando próprio (`ports[].run` da receita) sobem na próxima subida de um
 * sandbox, pela variável: as dadas, ou todas (`null`; dar todas é o mesmo); sem nada (`undefined`),
 * fica como está. Não liga nem desliga nada agora. Uma variável sem comando próprio é recusada, com
 * as que têm; sem `run` na receita, a escolha precisa de pelo menos uma (senão nada subiria).
 * Devolve o sandbox como ficou.
 */
export class ChooseAppsService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly plans: PlanService,
  ) {}

  execute(id: string, apps: readonly string[] | null | undefined): Result<SandboxRecord, AppError> {
    const record = this.records.get(id);
    if (!record.ok || apps === undefined) return record;
    const plan = this.plans.execute(record.value);
    if (!plan.ok) return plan;
    const recipe = plan.value?.recipe;
    const known = knownOf(recipe);
    const unique = apps === null ? known : [...new Set(apps)];
    const refusal = refusalOf(unique, known, recipe);
    if (refusal !== null) return fail(refusal);
    const { apps: _before, ...rest } = record.value;
    const all = known.every((env) => unique.includes(env));
    return all ? this.records.put(rest) : this.records.put({ ...rest, apps: unique });
  }
}
