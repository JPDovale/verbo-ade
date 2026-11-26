import { runTool } from '../shared/tools.js';
import type { Outcome } from './outcome.js';
import { lintOutcome } from './reports.js';

/** `lint`: oxlint com o `.oxlintrc.json` da raiz, avisos contando como erro. */
export async function checkLint(root: string): Promise<Outcome> {
  return lintOutcome(await runTool(root, 'oxlint', ['--format', 'unix', '--deny-warnings', '.']));
}
