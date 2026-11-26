import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { isSpec, listFiles } from '../shared/files.js';
import type { LineRange } from '../shared/git.js';
import { problem, type Problem } from '../shared/problem.js';
import type { MutationScore } from './baseline.js';
import type { TestPackage } from './packages.js';

/** Um alvo novo precisa matar pelo menos esta parte dos mutantes (IMAGO-T017). */
const MIN_MUTATION_SCORE = 80;

/** A cópia do pacote que o Stryker usa (ignorada pelo git, lint e formatação). */
const SANDBOX = '.imago/mutation-sandbox';

/** O resultado da última corrida, que o modo incremental reaproveita (ignorado pelo git). */
const INCREMENTAL_FILE = '.imago/mutation-cache/incremental.json';

/** O hash das specs da última corrida: mudou, e o resultado guardado não vale mais. */
const SPECS_DIGEST_FILE = '.imago/mutation-cache/specs.sha256';

/** Um arquivo a mutar: inteiro, ou só as faixas de linhas alteradas. */
export interface MutationTarget {
  readonly file: string;
  readonly lines: 'all' | readonly LineRange[];
}

export type MutationScope = 'off' | 'changed' | 'all';

interface MutantResult {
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
function fileMutations(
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
function mutateEntries(targets: readonly MutationTarget[]): string[] {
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

interface StrykerApi {
  readonly Stryker: new (options: Record<string, unknown>) => {
    runMutationTest(): Promise<readonly MutantResult[]>;
  };
}

/**
 * As opções do Vitest para o Stryker: o config do pacote, ou as specs de `src`. No pool padrão do
 * Vitest (forks), não no do Stryker (threads): a spec que passa no `pnpm test` passa aqui também
 * (`process.chdir`, por exemplo, não existe numa worker thread).
 */
function vitestOptions(pkg: TestPackage): Record<string, string> {
  const scope = pkg.vitestConfig === undefined ? { dir: 'src' } : { configFile: pkg.vitestConfig };
  return { ...scope, pool: 'forks' };
}

/**
 * O que não vai para o sandbox. O tsconfig de uma ferramenta estende o da raiz (`../../`), que lá
 * dentro não existe: fica de fora, e o Vite acha o do pacote real, subindo as pastas.
 */
function ignorePatterns(pkg: TestPackage): string[] {
  const always = ['out', 'dist', 'tools', '.imago', 'resources', 'build'];
  return pkg.dir === '' ? always : [...always, 'tsconfig.json'];
}

/** Um hash de todas as specs do pacote (caminho e conteúdo). */
function specsDigest(root: string): string {
  const hash = createHash('sha256');
  listFiles(root, 'src')
    .filter(isSpec)
    .forEach((file) => hash.update(`${file}\n${readFileSync(join(root, file), 'utf8')}\n`));
  return hash.digest('hex');
}

/**
 * O Stryker só reaproveita um resultado quando nenhuma spec mudou desde a corrida que o gravou: o
 * incremental dele não percebe uma spec reescrita sem mudar o nome do caso (um mutante que ela agora
 * mata seguiria vivo, um que ela deixou de matar seguiria morto).
 */
function specsChanged(root: string, digest: string): boolean {
  const file = join(root, SPECS_DIGEST_FILE);
  return !existsSync(file) || readFileSync(file, 'utf8') !== digest;
}

function recordSpecs(root: string, digest: string): void {
  const file = join(root, SPECS_DIGEST_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, digest);
}

/** Todos os núcleos menos um: a máquina continua usável enquanto a mutação roda. */
function concurrency(): number {
  return Math.max(1, availableParallelism() - 1);
}

/**
 * Testes de mutação (Stryker) sobre os alvos do pacote: todo mutante precisa derrubar alguma spec.
 * Incremental: os mutantes de arquivos (e specs) que não mudaram desde a última corrida reaproveitam
 * o resultado.
 */
export async function runMutation(
  pkg: TestPackage,
  targets: readonly MutationTarget[],
): Promise<FileMutation[]> {
  if (targets.length === 0) return [];
  const require = createRequire(import.meta.url);
  const { Stryker } = (await import(require.resolve('@stryker-mutator/core'))) as StrykerApi;
  const previous = { cwd: process.cwd(), exitCode: process.exitCode };
  const digest = specsDigest(pkg.root);
  process.chdir(pkg.root);
  try {
    const results = await new Stryker({
      testRunner: 'vitest',
      plugins: [require.resolve('@stryker-mutator/vitest-runner')],
      vitest: vitestOptions(pkg),
      mutate: mutateEntries(targets),
      ignorePatterns: ignorePatterns(pkg),
      concurrency: concurrency(),
      incremental: true,
      incrementalFile: INCREMENTAL_FILE,
      force: specsChanged(pkg.root, digest),
      coverageAnalysis: 'perTest',
      tsconfigFile: '.imago/no-tsconfig.json',
      tempDirName: SANDBOX,
      cleanTempDir: true,
      logLevel: 'error',
      fileLogLevel: 'off',
      reporters: [],
      warnings: { slow: false },
    }).runMutationTest();
    recordSpecs(pkg.root, digest);
    return fileMutations(pkg.root, targets, results);
  } finally {
    process.chdir(previous.cwd);
    process.exitCode = previous.exitCode;
  }
}
