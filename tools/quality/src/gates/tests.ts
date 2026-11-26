import type { Manifest } from '../shared/manifest.js';
import { changedLines } from '../shared/git.js';
import type { MutationScope } from '../tests/mutation.js';
import { checkTests } from '../tests/gate.js';
import { outcomeOf, type Outcome } from './outcome.js';

export interface TestsGateOptions {
  readonly mutation: MutationScope;
  readonly base: string | undefined;
}

/** `tests`: definições, regras das specs, execução, baseline e (fora do pre-commit) mutação. */
export async function checkTestsGate(
  root: string,
  manifest: Manifest,
  options: TestsGateOptions,
): Promise<Outcome> {
  const changed = options.mutation === 'changed' ? changedLines(root, options.base) : new Map();
  const runs = await checkTests(root, manifest, {
    mutation: options.mutation,
    changed,
    compareBaseline: true,
  });
  const cases = runs.reduce((total, run) => total + Object.keys(run.cases).length, 0);
  const mutated = runs.reduce((total, run) => total + run.mutations.length, 0);
  const detail = `${cases} casos${mutated > 0 ? `, mutação em ${mutated} arquivo(s)` : ''}`;
  return outcomeOf(
    'tests',
    runs.flatMap((run) => run.problems),
    detail,
  );
}
