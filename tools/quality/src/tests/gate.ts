import { readSource } from '../shared/source.js';
import type { ChangedLines } from '../shared/git.js';
import type { Manifest } from '../shared/manifest.js';
import type { Problem } from '../shared/problem.js';
import { BASELINE_FILE, baselineProblems, readBaseline, type Baseline } from './baseline.js';
import { casesOf } from './cases.js';
import { readDefinitions, validateDefinitions } from './definitions.js';
import {
  mutationProblems,
  runMutation,
  type FileMutation,
  type MutationScope,
  type MutationTarget,
} from './mutation.js';
import { packageFiles, testPackages, type TestPackage } from './packages.js';
import { failureProblems, runSpecs } from './runner.js';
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
  const failures = failureProblems(prefix, runSpecs(pkg));
  const cases = currentCases(pkg, named);
  const recorded = readBaseline(pkg.root);
  const baseline = options.compareBaseline
    ? baselineProblems(`${prefix}${BASELINE_FILE}`, recorded, cases)
    : [];
  const mutations =
    failures.length === 0
      ? await runMutation(
          pkg,
          mutated(
            pkg,
            targets.map((target) => target.file),
            specs,
            options,
          ),
        )
      : [];
  const problems = [
    ...staticProblems,
    ...failures,
    ...baseline,
    ...mutationProblems(prefix, mutations, recorded.mutation),
  ];
  return { pkg, problems, cases, mutations, failed: failures.length > 0 };
}

export async function checkTests(
  root: string,
  manifest: Manifest,
  options: TestOptions,
): Promise<PackageRun[]> {
  const runs: PackageRun[] = [];
  for (const pkg of testPackages(root, manifest))
    runs.push(await checkPackage(pkg, manifest, options));
  return runs;
}
