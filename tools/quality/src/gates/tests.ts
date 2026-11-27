import type { Manifest } from '../shared/manifest.js';
import { changedLines } from '../shared/git.js';
import { checkTests } from '../tests/gate.js';
import { outcomeOf, type Outcome } from './outcome.js';

export interface TestsGateOptions {
  readonly base: string | undefined;
  /** Rodar todas as specs (`--full`), não só as afetadas pelo que mudou. */
  readonly full: boolean;
}

/** O que o gate conduz: o git e o gate de testes de cada pacote (as specs passam dublês). */
interface TestsGateTools {
  readonly changedLines: typeof changedLines;
  readonly checkTests: typeof checkTests;
}

/** `tests`: definições, regras das specs, execução (todas ou as afetadas) e baseline. */
export function checkTestsGate(
  root: string,
  manifest: Manifest,
  options: TestsGateOptions,
  tools: TestsGateTools = { changedLines, checkTests },
): Outcome {
  const scope = options.full ? 'all' : new Set(tools.changedLines(root, options.base).keys());
  const runs = tools.checkTests(root, manifest, { compareBaseline: true, scope });
  const cases = runs.reduce((total, run) => total + Object.keys(run.cases).length, 0);
  return outcomeOf(
    'tests',
    runs.flatMap((run) => run.problems),
    `${cases} casos`,
  );
}
