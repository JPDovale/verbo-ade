import { runTool } from '../shared/tools.js';
import type { Outcome } from './outcome.js';
import { formatOutcome } from './reports.js';

/** O Prettier só reconfere os arquivos que mudaram desde a última vez. */
const CACHE = ['--cache', '--cache-location', '.quality/cache/prettier.json'];

/** `format`: o Prettier com o `.prettierrc.json` da raiz. */
export async function checkFormat(root: string): Promise<Outcome> {
  return formatOutcome(await runTool(root, 'prettier', ['--check', ...CACHE, '.']));
}

/** `pnpm format`: formata tudo. */
export async function writeFormat(root: string): Promise<boolean> {
  const result = await runTool(root, 'prettier', ['--write', ...CACHE, '--log-level', 'warn', '.']);
  return result.status === 0;
}
