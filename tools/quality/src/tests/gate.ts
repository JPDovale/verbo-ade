import { readSource } from '../shared/source.js';
import type { ChangedLines } from '../shared/git.js';
import type { Manifest } from '../shared/manifest.js';
import type { Problem } from '../shared/problem.js';
import { BASELINE_FILE, baselineProblems, readBaseline, type Baseline } from './baseline.js';
import { casesOf } from './cases.js';
import { readDefinitions, validateDefinitions, type Definitions } from './definitions.js';
import { runMutation, type MutationScope } from './mutation.js';
import { packageFiles, testPackages, type Target, type TestPackage } from './packages.js';
import { failureProblems, type CaseResult } from './results.js';
import { runSpecs } from './runner.js';
import { affectedFiles } from './scope.js';
import { mutationProblems, type FileMutation, type MutationTarget } from './scores.js';
import { missingSpecs, nameSpec, specProblems, type NamedSpec } from './specs.js';

export interface PackageRun {
  readonly pkg: TestPackage;
  readonly problems: readonly Problem[];
  /** Os casos das specs como estão agora (o que a baseline gravaria). */
  readonly cases: Baseline['cases'];
  readonly mutations: readonly FileMutation[];
  readonly failed: boolean;
}

export interface TestOptions {
  readonly mutation: MutationScope;
  /** As linhas alteradas por arquivo, relativo à raiz do repositório (para `--mutation changed`). */
  readonly changed: ChangedLines;
  /** `pnpm test` grava a baseline: não a compara. */
  readonly compareBaseline: boolean;
  /** Que specs rodar: todas, ou só as afetadas por estes arquivos (relativos à raiz do repositório). */
  readonly scope: 'all' | ReadonlySet<string>;
}

/**
 * O que o gate conduz: o Vitest e o Stryker. Os reais têm specs e2e; as specs do gate passam dublês,
 * e nenhuma delas sobe um programa.
 */
interface TestTools {
  readonly runSpecs: (pkg: TestPackage, related?: readonly string[]) => CaseResult[];
  readonly runMutation: (
    pkg: TestPackage,
    targets: readonly MutationTarget[],
  ) => Promise<FileMutation[]>;
}

/** As specs do pacote que a alteração afeta: todas, as relacionadas, ou nenhuma. */
function runAffected(
  pkg: TestPackage,
  scope: TestOptions['scope'],
  tools: TestTools,
): CaseResult[] {
  const files = affectedFiles(pkg.dir, scope);
  if (files === 'all') return tools.runSpecs(pkg);
  return files.length === 0 ? [] : tools.runSpecs(pkg, files);
}

function prefixOf(pkg: TestPackage): string {
  return pkg.dir === '' ? '' : `${pkg.dir}/`;
}

function currentCases(pkg: TestPackage, named: readonly NamedSpec[]): Baseline['cases'] {
  return Object.fromEntries(
    named.flatMap((spec) =>
      casesOf(readSource(pkg.root, spec.file)).flatMap((item) =>
        item.id === undefined
          ? []
          : [[item.id, { spec: spec.file, assertions: item.assertions }] as const],
      ),
    ),
  );
}

/**
 * Os alvos que a mutação cobra: os de nível `unit`. Um alvo `e2e` só conduz um programa externo
 * (tsc, Stryker, Vitest…) e é testado de verdade, sem mutação: a lógica dele mora num módulo `unit`.
 */
function mutable(targets: readonly Target[], definitions: Definitions): string[] {
  return targets
    .filter((target) => definitions.targets[target.file]?.level !== 'e2e')
    .map((target) => target.file);
}

/**
 * O que vai para a mutação: os alvos que já têm spec (os outros reprovam na T002), inteiros com
 * `all`, ou só as linhas alteradas com `changed`.
 */
function mutated(
  pkg: TestPackage,
  targets: readonly string[],
  specs: readonly string[],
  options: TestOptions,
): MutationTarget[] {
  if (options.mutation === 'off') return [];
  const tested = targets.filter((file) =>
    specs.some((spec) => spec.startsWith(`${file.replace(/\.tsx?$/, '')}.`)),
  );
  if (options.mutation === 'all') return tested.map((file) => ({ file, lines: 'all' }));
  return tested.flatMap((file) => {
    const lines = options.changed.get(`${prefixOf(pkg)}${file}`);
    return lines === undefined ? [] : [{ file, lines }];
  });
}

/** O gate de testes de um pacote: definições, specs, execução, baseline e mutação. */
async function checkPackage(
  pkg: TestPackage,
  manifest: Manifest,
  options: TestOptions,
  tools: TestTools,
): Promise<PackageRun> {
  const prefix = prefixOf(pkg);
  const { targets, specs, files } = packageFiles(pkg, manifest);
  const definitions = readDefinitions(pkg.root);
  const naming = specs.map((spec) => nameSpec(prefix, spec, targets, definitions));
  const named = naming.filter((item): item is NamedSpec => 'target' in item);
  const fileSet = new Set(files);
  const staticProblems = [
    ...validateDefinitions(prefix, targets, definitions),
    ...missingSpecs(prefix, targets, definitions, specs),
    ...naming.filter((item): item is Problem => 'code' in item),
    ...named.flatMap((spec) =>
      specProblems(prefix, readSource(pkg.root, spec.file), spec, fileSet),
    ),
  ];
  const failures = failureProblems(prefix, runAffected(pkg, options.scope, tools));
  const cases = currentCases(pkg, named);
  const recorded = readBaseline(pkg.root);
  const baseline = options.compareBaseline
    ? baselineProblems(`${prefix}${BASELINE_FILE}`, recorded, cases)
    : [];
  const mutations =
    failures.length === 0
      ? await tools.runMutation(pkg, mutated(pkg, mutable(targets, definitions), specs, options))
      : [];
  const problems = [
    ...staticProblems,
    ...failures,
    ...baseline,
    ...mutationProblems(prefix, mutations, recorded.mutation),
  ];
  return { pkg, problems, cases, mutations, failed: failures.length > 0 };
}

/** O gate de testes de cada pacote, um depois do outro. */
export async function checkTests(
  root: string,
  manifest: Manifest,
  options: TestOptions,
  tools: TestTools = { runSpecs, runMutation },
): Promise<PackageRun[]> {
  const runs: PackageRun[] = [];
  for (const pkg of testPackages(root, manifest))
    runs.push(await checkPackage(pkg, manifest, options, tools));
  return runs;
}
