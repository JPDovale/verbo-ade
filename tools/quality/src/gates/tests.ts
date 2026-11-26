import type { Manifest } from '../shared/manifest.js';
import { changedLines } from '../shared/git.js';
import type { MutationScope } from '../tests/mutation.js';
import { checkTests } from '../tests/gate.js';
import { outcomeOf, type Outcome } from './outcome.js';

export interface TestsGateOptions {
  readonly mutation: MutationScope;
  readonly base: string | undefined;
  /** Rodar todas as specs (`--full`), não só as afetadas pelo que mudou. */
  readonly full: boolean;
}

/** O que o gate conduz: o git e o gate de testes de cada pacote (as specs passam dublês). */
interface TestsGateTools {
  readonly changedLines: typeof changedLines;
  readonly checkTests: typeof checkTests;
}

/** `tests`: definições, regras das specs, execução, baseline e (fora do pre-commit) mutação. */
export async function checkTestsGate(
  root: string,
  manifest: Manifest,
  options: TestsGateOptions,
  tools: TestsGateTools = { changedLines, checkTests },
): Promise<Outcome> {
  const changed = tools.changedLines(root, options.base);
  const runs = await tools.checkTests(root, manifest, {
    mutation: options.mutation,
    changed,
    compareBaseline: true,
    scope: options.full ? 'all' : new Set(changed.keys()),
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
