import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { isSpec, listFiles } from '../shared/files.js';
import type { TestPackage } from './packages.js';
import {
  concurrency,
  fileMutations,
  ignorePatterns,
  mutateEntries,
  vitestOptions,
  type FileMutation,
  type MutantResult,
  type MutationTarget,
} from './scores.js';

/** A cópia do pacote que o Stryker usa (ignorada pelo git, lint e formatação). */
const SANDBOX = '.quality/mutation-sandbox';

/** O resultado da última corrida, que o modo incremental reaproveita (ignorado pelo git). */
const INCREMENTAL_FILE = '.quality/mutation-cache/incremental.json';

/** O hash das specs da última corrida: mudou, e o resultado guardado não vale mais. */
const SPECS_DIGEST_FILE = '.quality/mutation-cache/specs.sha256';

export type MutationScope = 'off' | 'changed' | 'all';

interface StrykerApi {
  readonly Stryker: new (options: Record<string, unknown>) => {
    runMutationTest(): Promise<readonly MutantResult[]>;
  };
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
  // Com uma spec mudada, nenhum resultado guardado vale mais: nem o dos alvos desta corrida, nem o
  // dos outros (que uma corrida seguinte reaproveitaria, já com o hash novo gravado).
  const stale = specsChanged(pkg.root, digest);
  if (stale) rmSync(join(pkg.root, INCREMENTAL_FILE), { force: true });
  process.chdir(pkg.root);
  try {
    const results = await new Stryker({
      testRunner: 'vitest',
      plugins: [require.resolve('@stryker-mutator/vitest-runner')],
      vitest: vitestOptions(pkg),
      mutate: mutateEntries(targets),
      ignorePatterns: ignorePatterns(pkg),
      concurrency: concurrency(availableParallelism()),
      incremental: true,
      incrementalFile: INCREMENTAL_FILE,
      force: stale,
      coverageAnalysis: 'perTest',
      tsconfigFile: '.quality/no-tsconfig.json',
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
