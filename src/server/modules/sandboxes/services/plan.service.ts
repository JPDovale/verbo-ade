import type { AppError } from '../../../../shared/kernel/error';
import { diskPathIn } from '../../../../shared/kernel/place';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Recipe, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type {
  ComposeProvider,
  ComposeService,
  Published,
} from '../../../shared/providers/compose/compose.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { RecipesRepository } from '../repositories/recipes.repository';
import type { RecordsRepository } from '../repositories/records.repository';

/** Uma porta que o sandbox reserva: a variável dela e a porta de sempre, se o projeto tem uma. */
interface Wanted {
  readonly name: string;
  readonly usual: number | null;
}

/** Uma porta publicada num compose, com a variável que a porta do sandbox dela ganha. */
interface Mapped extends Published {
  readonly name: string;
}

/** Um compose da receita, lido da cópia do sandbox. */
export interface Composed {
  /** O arquivo, relativo à raiz. */
  readonly file: string;
  readonly text: string;
  /** O `name:` dele, se tem. */
  readonly name: string | null;
  readonly published: readonly Mapped[];
  /** Os serviços dele, com os de que cada um depende. */
  readonly services: readonly ComposeService[];
}

/** Os serviços dos composes de um sandbox: os que sobem e os que ficam desligados, na ordem. */
export interface Containers {
  readonly on: readonly string[];
  readonly off: readonly string[];
}

/** Como um sandbox sobe: a receita, as portas que ele reserva, a que diz que subiu e os composes. */
export interface Plan {
  readonly recipe: Recipe;
  readonly wanted: readonly Wanted[];
  readonly open: string | null;
  readonly composes: readonly Composed[];
  /**
   * Num contexto de várias pastas, as portas dos sandboxes que sobem junto (o do principal e os que
   * o acompanham), com o nome do repositório na frente: a `PORT` da `api` vira `API_PORT`.
   */
  readonly group?: Readonly<Record<string, string>>;
}

/** O nome de variável de uma porta publicada: `COMPOSE_POSTGRES_5432`. */
function variableOf(published: Published): string {
  const service = published.service.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  return `COMPOSE_${service}_${String(published.target)}`;
}

/** O prefixo das portas de um repositório no ambiente dos outros: `/repos/minha-api` → `MINHA_API`. */
function prefixOf(project: string): string {
  const name = project.split(/[\\/]/).filter(Boolean).at(-1) ?? project;
  return name.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

/** Um nome que ainda não foi usado (`_2`, `_3`… quando dois composes publicam o mesmo serviço). */
function unique(name: string, taken: Set<string>): string {
  const free = [
    name,
    ...Array.from({ length: taken.size }, (_, at) => `${name}_${String(at + 2)}`),
  ].find((candidate) => !taken.has(candidate));
  const chosen = free ?? `${name}_${String(taken.size + 2)}`;
  taken.add(chosen);
  return chosen;
}

/**
 * O plano de subida de um sandbox: a receita do projeto (a da pasta do projeto) e, dos composes
 * dela (lidos da cópia do sandbox, que é a branch dele), as portas que cada serviço publica no host.
 * Cada porta, da receita ou de um compose, vira uma variável que o sandbox reserva. Num contexto de
 * várias pastas, o plano leva também as portas dos sandboxes que sobem junto. Sem receita, nenhum
 * plano.
 */
export class PlanService {
  constructor(
    private readonly recipes: RecipesRepository,
    private readonly disk: DocumentsProvider,
    private readonly compose: ComposeProvider,
    private readonly records?: RecordsRepository,
  ) {}

  /**
   * Os serviços dos composes que sobem num sandbox: sem escolha, todos; com uma, os escolhidos e os
   * de que eles dependem (o `depends_on`, também os de outro compose da receita), e o resto
   * desligado.
   */
  static containersOf(composes: readonly Composed[], chosen?: readonly string[]): Containers {
    const services = composes.flatMap((composed) => composed.services);
    const names = [...new Set(services.map((service) => service.name))];
    if (chosen === undefined) return { on: names, off: [] };
    const needs = new Map<string, string[]>();
    for (const service of services)
      needs.set(service.name, [...(needs.get(service.name) ?? []), ...service.needs]);
    const on = new Set<string>();
    const pending = [...chosen];
    for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
      if (on.has(name)) continue;
      on.add(name);
      pending.push(...(needs.get(name) ?? []));
    }
    return {
      on: names.filter((name) => on.has(name)),
      off: names.filter((name) => !on.has(name)),
    };
  }

  execute(record: SandboxRecord): Result<Plan | null, AppError> {
    const recipe = this.recipes.read(record.project);
    if (!recipe.ok || recipe.value === null) return recipe.ok ? ok(null) : recipe;
    const taken = new Set(recipe.value.ports.map((port) => port.env));
    const composes: Composed[] = [];
    for (const file of recipe.value.compose) {
      const text = this.disk.readText(diskPathIn(record.path, file));
      if (!text.ok) return text;
      const inspected = this.compose.inspect(text.value);
      if (!inspected.ok)
        return {
          ok: false,
          error: { ...inspected.error, message: `${file}: ${inspected.error.message}` },
        };
      composes.push({
        file,
        text: text.value,
        name: inspected.value.name,
        published: inspected.value.published.map((port) => ({
          ...port,
          name: unique(variableOf(port), taken),
        })),
        services: inspected.value.services,
      });
    }
    const { ports } = recipe.value;
    return ok({
      recipe: recipe.value,
      wanted: [
        ...ports.map((port) => ({ name: port.env, usual: port.default ?? null })),
        ...composes.flatMap((composed) =>
          composed.published.map((port) => ({ name: port.name, usual: port.host })),
        ),
      ],
      open: (ports.find((port) => port.open === true) ?? ports[0])?.env ?? null,
      composes,
      ...this.group(record),
    });
  }

  /** As portas dos outros sandboxes do mesmo contexto (sem contexto, nenhuma). */
  private group(record: SandboxRecord): Pick<Plan, 'group'> {
    const all = this.records?.all();
    if (all === undefined || !all.ok) return {};
    const leader = record.context ?? record.id;
    const group = Object.fromEntries(
      all.value
        .filter(
          (other) => other.id !== record.id && (other.id === leader || other.context === leader),
        )
        .flatMap((other) =>
          Object.entries(other.ports).map(([name, port]) => [
            `${prefixOf(other.project)}_${name}`,
            String(port),
          ]),
        ),
    );
    return Object.keys(group).length === 0 ? {} : { group };
  }
}
