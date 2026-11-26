import type { Manifest } from '../shared/manifest.js';
import { problem } from '../shared/problem.js';
import type { DiffMode } from '../diff/changes.js';
import type { MutationScope } from '../tests/mutation.js';
import { checkDeadCode } from './dead-code.js';
import { checkDiff } from './diff.js';
import { checkDuplication } from './duplication.js';
import { checkFormat } from './format.js';
import { checkLint } from './lint.js';
import type { Outcome } from './outcome.js';
import { checkStructure } from './structure.js';
import { checkTestsGate } from './tests.js';
import { checkTypes } from './types.js';

export const GATES = [
  'structure',
  'types',
  'lint',
  'format',
  'dead-code',
  'duplication',
  'tests',
  'diff',
] as const;
export type GateName = (typeof GATES)[number];

export interface RunOptions {
  readonly root: string;
  readonly manifest: Manifest;
  readonly mutation: MutationScope;
  readonly base: string | undefined;
  readonly diff: DiffMode;
}

type Gate = (options: RunOptions) => Outcome | Promise<Outcome>;

const RUNNERS: Readonly<Record<GateName, Gate>> = {
  structure: ({ root, manifest }) => checkStructure(root, manifest),
  types: ({ root }) => checkTypes(root),
  lint: ({ root }) => checkLint(root),
  format: ({ root }) => checkFormat(root),
  'dead-code': ({ root }) => checkDeadCode(root),
  duplication: ({ root, manifest }) =>
    checkDuplication(root, [
      'src',
      ...Object.keys(manifest.tools).map((name) => `tools/${name}/src`),
    ]),
  tests: ({ root, manifest, mutation, base }) => checkTestsGate(root, manifest, { mutation, base }),
  diff: ({ root, diff }) => checkDiff(root, diff),
};

export function isGate(name: string): name is GateName {
  return (GATES as readonly string[]).includes(name);
}

/** Um gate que quebra (a ferramenta falhou) vira um gate reprovado, com o erro. */
async function runGate(name: GateName, options: RunOptions): Promise<Outcome> {
  try {
    return await RUNNERS[name](options);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      name,
      status: 'fail',
      detail: 'o gate não rodou',
      problems: [problem('gate-error', name, message, 'Corrija o erro acima e rode de novo.')],
    };
  }
}

/** Roda os gates pedidos, na ordem de GATES, avisando cada um que termina. */
export async function runGates(
  names: readonly GateName[],
  options: RunOptions,
  onDone: (outcome: Outcome) => void,
): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  for (const name of GATES.filter((gate) => names.includes(gate))) {
    const outcome = await runGate(name, options);
    onDone(outcome);
    outcomes.push(outcome);
  }
  return outcomes;
}
