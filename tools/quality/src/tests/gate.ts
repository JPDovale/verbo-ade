import { readSource } from '../shared/source.js';
import type { Manifest } from '../shared/manifest.js';
import type { Problem } from '../shared/problem.js';
import { BASELINE_FILE, baselineProblems, readBaseline, type Baseline } from './baseline.js';
import { casesOf } from './cases.js';
import { readDefinitions, validateDefinitions } from './definitions.js';
import { packageFiles, testPackages, type TestPackage } from './packages.js';
import { failureProblems, type CaseResult } from './results.js';
import { runSpecs } from './runner.js';
import { affectedFiles } from './scope.js';
import { missingSpecs, nameSpec, specProblems, type NamedSpec } from './specs.js';

export interface PackageRun {
  readonly pkg: TestPackage;
  readonly problems: readonly Problem[];
  /** Os casos das specs como estão agora (o que a baseline gravaria). */
  readonly cases: Baseline['cases'];
  readonly failed: boolean;
}

export interface TestOptions {
  /** `pnpm test` grava a baseline: não a compara. */
  readonly compareBaseline: boolean;
  /** Que specs rodar: todas, ou só as afetadas por estes arquivos (relativos à raiz do repositório). */
  readonly scope: 'all' | ReadonlySet<string>;
}

/**
 * O que o gate conduz: o Vitest. O real tem specs e2e; as specs do gate passam um dublê, e nenhuma
 * delas sobe um programa.
 */
interface TestTools {
  readonly runSpecs: (pkg: TestPackage, related?: readonly string[]) => CaseResult[];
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

/** O gate de testes de um pacote: definições, specs, execução e baseline. */
function checkPackage(
  pkg: TestPackage,
  manifest: Manifest,
  options: TestOptions,
  tools: TestTools,
): PackageRun {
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
  const baseline = options.compareBaseline
    ? baselineProblems(`${prefix}${BASELINE_FILE}`, readBaseline(pkg.root), cases)
    : [];
  const problems = [...staticProblems, ...failures, ...baseline];
  return { pkg, problems, cases, failed: failures.length > 0 };
}

/** O gate de testes de cada pacote, um depois do outro. */
export function checkTests(
  root: string,
  manifest: Manifest,
  options: TestOptions,
  tools: TestTools = { runSpecs },
): PackageRun[] {
  return testPackages(root, manifest).map((pkg) => checkPackage(pkg, manifest, options, tools));
}
