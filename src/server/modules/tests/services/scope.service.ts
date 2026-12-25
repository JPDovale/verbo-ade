import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Recipe, Suite } from '../../../../shared/schemas/sandbox.schema';
import type { RecipesPort } from '../../sandboxes/public.port';

/** Quantos caminhos um pedido de testes leva, no máximo. */
const LIMIT = 100;

/** Uma unidade do Windows no começo (`C:\x`, `C:/x`, `C:x`). */
const DRIVE = /^[A-Za-z]:/;

/**
 * O escopo de um pedido de testes: a receita do projeto, as baterias que rodam, os caminhos
 * normalizados (nenhum: o repositório inteiro) e, num pedido com caminhos e sem baterias, as do
 * projeto que ficaram de fora por não aceitá-los.
 */
export interface Scope {
  readonly recipe: Recipe;
  readonly suites: string[];
  readonly paths: string[];
  readonly pathless: string[];
}

/** Por que um caminho é recusado, ou o caminho normalizado. */
function normalized(path: string): Result<string, string> {
  if (path.trim() === '') return fail('está vazio');
  if (/[\n\r\0]/.test(path)) return fail('tem quebra de linha ou NUL');
  const slashed = path.replaceAll('\\', '/');
  if (slashed.startsWith('/') || DRIVE.test(slashed))
    return fail('é absoluto; diga-o a partir da raiz da cópia testada');
  const segments = slashed.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.includes('..')) return fail('sai da cópia (tem um segmento ..)');
  if (segments.length === 0)
    return fail('é a raiz da cópia; para o repositório inteiro, não passe caminhos');
  // Um caminho que começa com `-` chegaria à ferramenta como uma opção dela.
  if (segments[0]?.startsWith('-') === true)
    return fail('começa com -, e a ferramenta o leria como uma opção');
  return ok(segments.join('/'));
}

/**
 * Os caminhos prontos para as baterias: com `/` no lugar de `\`, sem `./`, sem `/` repetida nem no
 * fim, sem repetidos e em ordem (os globs ficam como vieram). Recusa o caminho vazio, o absoluto, o
 * que tem quebra de linha ou NUL, o que sai da cópia com `..`, o que é a raiz e o que começa com
 * `-` (seria uma opção da ferramenta), e mais de 100.
 */
function pathsOf(paths: readonly string[]): Result<string[], AppError> {
  if (paths.length > LIMIT)
    return fail({
      code: 'invalid-paths',
      message: `Caminhos demais: ${String(paths.length)} (até ${String(LIMIT)} por pedido).`,
    });
  const kept = new Set<string>();
  for (const path of paths) {
    const one = normalized(path);
    if (!one.ok)
      return fail({
        code: 'invalid-paths',
        message: `Caminho recusado: ${JSON.stringify(path)} ${one.error}. Os caminhos são relativos à raiz da cópia testada.`,
      });
    kept.add(one.value);
  }
  return ok([...kept].toSorted());
}

/**
 * As baterias do pedido. Sem caminhos, as pedidas (sem nenhuma, todas). Com caminhos, só as que
 * aceitam caminhos (com `paths` na receita): as pedidas, se todas aceitam, ou, sem nenhuma pedida,
 * todas as que aceitam (as outras ficam de fora, para o relatório avisar).
 */
function chosenOf(
  suites: readonly Suite[],
  asked: readonly string[],
  paths: readonly string[],
): Result<Pick<Scope, 'suites' | 'pathless'>, AppError> {
  const known = suites.map((suite) => suite.id);
  if (paths.length === 0)
    return ok({ suites: asked.length === 0 ? known : [...asked], pathless: [] });
  const accepting = suites.filter((suite) => suite.paths !== undefined).map((suite) => suite.id);
  if (accepting.length === 0)
    return fail({
      code: 'paths-unsupported',
      message:
        'Nenhuma bateria do projeto aceita caminhos: escreva `paths` (o comando que roda a bateria só sobre os caminhos, que chegam em VERBO_PATHS) na bateria, em .verbo/sandbox.yaml.',
    });
  const refused = asked.filter((suite) => !accepting.includes(suite));
  if (refused.length > 0)
    return fail({
      code: 'paths-unsupported',
      message: `Baterias que não aceitam caminhos (sem \`paths\` na receita): ${refused.join(', ')}. As que aceitam: ${accepting.join(', ')}.`,
    });
  if (asked.length > 0) return ok({ suites: [...asked], pathless: [] });
  return ok({ suites: accepting, pathless: known.filter((id) => !accepting.includes(id)) });
}

/**
 * O escopo de um pedido de testes, pela receita do projeto: ela precisa ter `tests`, e as baterias
 * pedidas, existir nela. Os caminhos (arquivos, pastas ou globs, relativos à raiz da cópia testada)
 * saem normalizados, e com eles só rodam as baterias que os aceitam; se o caminho existe, quem diz
 * é a bateria.
 */
export class ScopeService {
  constructor(private readonly recipes: RecipesPort) {}

  execute(
    project: string,
    asked: readonly string[],
    paths: readonly string[],
  ): Result<Scope, AppError> {
    const recipe = this.recipes.read(project);
    if (!recipe.ok) return recipe;
    if (recipe.value?.tests === undefined)
      return fail({
        code: 'no-tests',
        message:
          'O projeto ainda não diz quais são os testes: escreva `tests` em .verbo/sandbox.yaml.',
      });
    const known = recipe.value.tests.suites.map((suite) => suite.id);
    const unknown = asked.filter((suite) => !known.includes(suite));
    if (unknown.length > 0)
      return fail({
        code: 'unknown-suite',
        message: `Baterias que o projeto não tem: ${unknown.join(', ')}. As que tem: ${known.join(', ')}.`,
      });
    const normal = pathsOf(paths);
    if (!normal.ok) return normal;
    const chosen = chosenOf(recipe.value.tests.suites, asked, normal.value);
    if (!chosen.ok) return chosen;
    return ok({ recipe: recipe.value, ...chosen.value, paths: normal.value });
  }
}
