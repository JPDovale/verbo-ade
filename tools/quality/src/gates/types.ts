import { runTool } from '../shared/tools.js';
import type { Outcome } from './outcome.js';
import { typesOutcome } from './reports.js';

/** Incremental: o tsc só reconfere o que mudou desde a última vez (o estado fica em `.quality/cache`). */
const CACHE = '.quality/cache';

/** Os projetos do TypeScript: os do app (com as specs) e os da ferramenta (código e specs). */
const PROJECTS: readonly (readonly string[])[] = [
  [
    '--noEmit',
    '-p',
    'tsconfig.node.json',
    '--incremental',
    '--tsBuildInfoFile',
    `${CACHE}/node.tsbuildinfo`,
  ],
  [
    '--noEmit',
    '-p',
    'tsconfig.web.json',
    '--incremental',
    '--tsBuildInfoFile',
    `${CACHE}/web.tsbuildinfo`,
  ],
  ['-b', 'tools/quality'],
  [
    '--noEmit',
    '-p',
    'tools/quality/tsconfig.spec.json',
    '--incremental',
    '--tsBuildInfoFile',
    `${CACHE}/quality-specs.tsbuildinfo`,
  ],
];

/** `types`: o TypeScript em todos os projetos, ao mesmo tempo. */
export async function checkTypes(root: string): Promise<Outcome> {
  const runs = await Promise.all(
    PROJECTS.map(async (args) => ({ args, result: await runTool(root, 'typescript', args) })),
  );
  return typesOutcome(runs);
}
