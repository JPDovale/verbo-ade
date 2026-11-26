import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runTool, type ToolResult } from '../shared/tools.js';
import type { Outcome } from './outcome.js';
import { deadCodeOutcome, knipConfig } from './reports.js';

/**
 * O config e o cache de cada passada ficam em `.quality/cache`, fora do que os outros gates (que rodam
 * ao mesmo tempo) olham; os padrões do config continuam relativos à raiz, onde o Knip roda.
 */
const CACHE = '.quality/cache';

/** Uma passada do Knip, com o seu config (nomes distintos, porque as duas rodam juntas). */
async function runKnip(root: string, pass: 'code' | 'specs'): Promise<ToolResult> {
  const file = `${CACHE}/knip-${pass}.json`;
  mkdirSync(join(root, CACHE), { recursive: true });
  writeFileSync(join(root, file), JSON.stringify(knipConfig(pass === 'specs')));
  try {
    return await runTool(root, 'knip', [
      '--config',
      file,
      '--cache',
      '--cache-location',
      `${CACHE}/knip-${pass}`,
      '--reporter',
      'json',
      '--no-exit-code',
      '--no-progress',
    ]);
  } finally {
    rmSync(join(root, file), { force: true });
  }
}

/** `dead-code`: arquivos, exports e dependências sem uso, em duas passadas (sem e com as specs) juntas. */
export async function checkDeadCode(root: string): Promise<Outcome> {
  const [code, specs] = await Promise.all([runKnip(root, 'code'), runKnip(root, 'specs')]);
  return deadCodeOutcome(code, specs);
}
