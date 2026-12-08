import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { relocate } from '../../../../shared/kernel/relocate';
import { fill } from '../../../../shared/kernel/template';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { CopyService } from './copy.service';
import type { IsolateService } from './isolate.service';
import type { Plan } from './plan.service';

/** As variáveis que dizem qual é o sandbox: as portas dele, o id, o nome e o projeto do compose. */
function varsOf(record: SandboxRecord): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(record.ports).map(([name, port]) => [name, String(port)])),
    SANDBOX_ID: record.id,
    SANDBOX_NAME: record.name,
    // Os containers de um sandbox não se misturam com os de outro (nem com os da pasta do projeto).
    COMPOSE_PROJECT_NAME: `verbo-${record.id}`,
  };
}

/** As portas de sempre → as do sandbox (a primeira que diz uma porta de sempre fica com ela). */
function movesOf(record: SandboxRecord, plan: Plan): Record<number, number> {
  const moves: Record<number, number> = {};
  for (const wanted of plan.wanted) {
    const leased = record.ports[wanted.name];
    if (wanted.usual !== null && leased !== undefined && moves[wanted.usual] === undefined)
      moves[wanted.usual] = leased;
  }
  return moves;
}

/**
 * Prepara a cópia de um sandbox para subir: copia os arquivos de fora do git e isola os composes,
 * com as portas dele no lugar das de sempre. Devolve o ambiente da aplicação: as variáveis da
 * receita (com as portas do sandbox), as que dizem qual é o sandbox (e as portas das outras pastas
 * do contexto, quando ele sobe com elas) e o PATH com o `docker` dele; e,
 * por cima de todas, as variáveis a mais que quem prepara der (as do arquivo dos testes).
 */
export class StageService {
  constructor(
    private readonly copy: CopyService,
    private readonly isolate: IsolateService,
  ) {}

  execute(
    record: SandboxRecord,
    plan: Plan,
    extra: Readonly<Record<string, string>> = {},
  ): Result<Record<string, string>, AppError> {
    // As portas das outras pastas do contexto entram como as do sandbox (no ambiente e nos `${…}`).
    const vars = { ...plan.group, ...varsOf(record) };
    const moves = movesOf(record, plan);
    // Na pasta do projeto, os arquivos não são reescritos: as variáveis deles vêm no ambiente.
    const copied = this.copy.execute(record, plan.recipe.copy, vars, moves);
    const isolated = this.isolate.execute(record, plan.composes, moves);
    if (!isolated.ok) return isolated;
    const placed = (values: Readonly<Record<string, string>>): Record<string, string> =>
      Object.fromEntries(
        Object.entries(values).map(([name, value]) => [name, relocate(fill(value, vars), moves)]),
      );
    const own = placed(plan.recipe.env);
    // O launcher dos containers do sandbox vai à frente do PATH da receita, se ela diz um.
    const { PATH: path, ...isolation } = isolated.value;
    const joined =
      path === undefined ? {} : { PATH: path.replace('${PATH}', own.PATH ?? '${PATH}') };
    // As variáveis a mais (as dos testes) valem por cima de todas, com as portas no lugar.
    return ok({ ...copied, ...own, ...isolation, ...joined, ...vars, ...placed(extra) });
  }
}
