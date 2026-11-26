import { relative } from 'node:path';
import type { LineRange } from '../shared/git.js';
import { problem, type Problem } from '../shared/problem.js';
import type { MutationScore } from './baseline.js';
import type { TestPackage } from './packages.js';

/** Um alvo novo precisa matar pelo menos esta parte dos mutantes (IMAGO-T017). */
const MIN_MUTATION_SCORE = 80;

/** Um arquivo a mutar: inteiro, ou só as faixas de linhas alteradas. */
export interface MutationTarget {
  readonly file: string;
  readonly lines: 'all' | readonly LineRange[];
}

/** Um mutante no relatório do Stryker. */
export interface MutantResult {
  readonly fileName: string;
  readonly status: string;
  readonly mutatorName: string;
  readonly replacement?: string;
  readonly location: { readonly start: { readonly line: number } };
}

export interface FileMutation extends MutationScore {
  readonly file: string;
  readonly survivors: readonly string[];
  /** Só as linhas alteradas foram mutadas: o score não é o do arquivo (e não vai para a baseline). */
  readonly partial: boolean;
}

const KILLED = new Set(['Killed', 'Timeout']);
const ALIVE = new Set(['Survived', 'NoCoverage']);

/** O score de um arquivo a partir dos mutantes dele que tiveram resultado. */
function fileMutation(target: MutationTarget, results: readonly MutantResult[]): FileMutation {
  const mutants = results.filter((result) => KILLED.has(result.status) || ALIVE.has(result.status));
  const survivors = mutants
    .filter((result) => ALIVE.has(result.status))
    .toSorted((a, b) => a.location.start.line - b.location.start.line);
  const score =
    mutants.length === 0
      ? 100
      : Math.round(((mutants.length - survivors.length) / mutants.length) * 1000) / 10;
  return {
    file: target.file,
    partial: target.lines !== 'all',
    score,
    mutants: mutants.length,
    survived: survivors.length,
    survivors: survivors.map(
      (result) =>
        `linha ${result.location.start.line}: ${result.mutatorName} → ${(result.replacement ?? '').replace(/\s+/g, ' ').slice(0, 50)}`,
    ),
  };
}

/** Os resultados agrupados por arquivo (relativo ao pacote). */
export function fileMutations(
  root: string,
  targets: readonly MutationTarget[],
  results: readonly MutantResult[],
): FileMutation[] {
  return targets.map((target) =>
    fileMutation(
      target,
      results.filter(
        (result) => relative(root, result.fileName).split('\\').join('/') === target.file,
      ),
    ),
  );
}

/** O `mutate` do Stryker: o arquivo, ou uma entrada `arquivo:início-fim` por faixa alterada. */
export function mutateEntries(targets: readonly MutationTarget[]): string[] {
  return targets.flatMap((target) =>
    target.lines === 'all'
      ? [target.file]
      : target.lines.map(([start, end]) => `${target.file}:${start}-${end}`),
  );
}

/**
 * IMAGO-T017 (alvo novo, ou as linhas alteradas, abaixo do mínimo) e IMAGO-T018 (score registrado
 * que caiu: só numa corrida do arquivo inteiro).
 */
export function mutationProblems(
  prefix: string,
  results: readonly FileMutation[],
  recorded: Readonly<Record<string, MutationScore>>,
): Problem[] {
  return results.flatMap((result) => {
    const before = recorded[result.file];
    const survive = `${result.survived} de ${result.mutants} mutantes sobrevivem: ${result.survivors.slice(0, 5).join('; ')}`;
    const hint =
      'Escreva o caso que distingue o mutante do código real (ele precisa falhar no mutante).';
    if (result.partial)
      return result.score < MIN_MUTATION_SCORE
        ? [
            problem(
              'IMAGO-T017',
              `${prefix}${result.file}`,
              `Score de mutação ${result.score}% nas linhas alteradas, abaixo de ${MIN_MUTATION_SCORE}% (${survive}).`,
              hint,
            ),
          ]
        : [];
    if (before && result.score < before.score)
      return [
        problem(
          'IMAGO-T018',
          `${prefix}${result.file}`,
          `O score de mutação caiu de ${before.score}% para ${result.score}% (${survive}).`,
          hint,
        ),
      ];
    if (!before && result.score < MIN_MUTATION_SCORE)
      return [
        problem(
          'IMAGO-T017',
          `${prefix}${result.file}`,
          `Score de mutação ${result.score}% abaixo de ${MIN_MUTATION_SCORE}% (${survive}).`,
          hint,
        ),
      ];
    return [];
  });
}

/**
 * As opções do Vitest para o Stryker: o config da mutação do pacote, ou as specs de `src`. No pool
 * padrão do Vitest (forks), não no do Stryker (threads): a spec que passa no `pnpm test` passa aqui
 * também (`process.chdir`, por exemplo, não existe numa worker thread).
 */
export function vitestOptions(pkg: TestPackage): Record<string, string> {
  const scope =
    pkg.mutationConfig === undefined ? { dir: 'src' } : { configFile: pkg.mutationConfig };
  return { ...scope, pool: 'forks' };
}

/**
 * O que não vai para o sandbox. O tsconfig de uma ferramenta estende o da raiz (`../../`), que lá
 * dentro não existe: fica de fora, e o Vite acha o do pacote real, subindo as pastas.
 */
export function ignorePatterns(pkg: TestPackage): string[] {
  const always = ['out', 'dist', 'tools', '.quality', 'resources', 'build'];
  return pkg.dir === '' ? always : [...always, 'tsconfig.json'];
}

/** Todos os núcleos menos um (e pelo menos um): a máquina continua usável enquanto a mutação roda. */
export function concurrency(cores: number): number {
  return Math.max(1, cores - 1);
}
