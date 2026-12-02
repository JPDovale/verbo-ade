import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import { PlanService } from './plan.service';

/** O sandbox com a escolha gravada, e se ela mudou (aí a aplicação no ar precisa subir de novo). */
export interface Chosen {
  readonly record: SandboxRecord;
  readonly changed: boolean;
}

/** Os nomes em ordem, numa linha só: duas escolhas iguais em outra ordem dão o mesmo texto. */
function keyOf(names: readonly string[] | null | undefined): string | null {
  return names === null || names === undefined ? null : [...names].toSorted().join('\n');
}

/**
 * A escolha sem repetir nomes (sem escolha, ou com todos, `null`: todos, inclusive os que a receita
 * ganhar depois), ou por que ela não vale: um nome que os composes não têm.
 */
function checked(
  services: readonly string[] | null,
  known: readonly string[],
): Result<string[] | null, AppError> {
  if (services === null) return ok(null);
  const unknown = services.filter((name) => !known.includes(name));
  if (unknown.length > 0)
    return fail({
      code: 'unknown-service',
      message:
        known.length === 0
          ? 'A receita do projeto não tem composes (compose: em .verbo/sandbox.yaml): não há serviços para escolher.'
          : `${unknown.join(', ')}: não está nos composes da receita. Os serviços: ${known.join(', ')}.`,
    });
  const unique = [...new Set(services)];
  return ok(known.every((name) => unique.includes(name)) ? null : unique);
}

/**
 * Grava quais serviços dos composes da receita sobem na próxima subida de um sandbox: os escolhidos
 * (e, ao subir, os de que eles dependem), ou todos (`null`). Não liga nem desliga nada agora. Um nome
 * que nenhum compose da receita tem é recusado, com os que existem.
 */
export class SelectService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly plans: PlanService,
  ) {}

  execute(id: string, services: readonly string[] | null): Result<Chosen, AppError> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const plan = this.plans.execute(record.value);
    if (!plan.ok) return plan;
    const wanted = checked(services, PlanService.containersOf(plan.value?.composes ?? []).on);
    if (!wanted.ok) return wanted;
    if (keyOf(record.value.services) === keyOf(wanted.value))
      return ok({ record: record.value, changed: false });
    const { services: _before, ...rest } = record.value;
    const saved = this.records.put(
      wanted.value === null ? rest : { ...rest, services: wanted.value },
    );
    return saved.ok ? ok({ record: saved.value, changed: true }) : saved;
  }
}
