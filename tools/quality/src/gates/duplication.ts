import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runTool } from '../shared/tools.js';
import type { Outcome } from './outcome.js';
import { duplicationOutcome, MIN_LINES, MIN_TOKENS } from './reports.js';

/** `duplication`: blocos repetidos (jscpd) em `dirs`, fora das specs e dos mocks. */
export async function checkDuplication(root: string, dirs: readonly string[]): Promise<Outcome> {
  const present = dirs.filter((dir) => existsSync(join(root, dir)));
  const output = mkdtempSync(join(tmpdir(), 'imago-jscpd-'));
  try {
    const result = await runTool(root, 'jscpd', [
      '--min-lines',
      String(MIN_LINES),
      '--min-tokens',
      String(MIN_TOKENS),
      '--absolute',
      '--format',
      'typescript,tsx',
      '--ignore',
      '**/node_modules/**,**/dist/**,**/*.spec.ts,**/*.spec.tsx,**/*.mock.ts',
      // Listas de import iguais não são lógica copiada: dois adapters do mesmo papel importam o mesmo.
      '--ignore-pattern',
      'import[^;]*;',
      '--reporters',
      'json',
      '--output',
      output,
      ...present,
    ]);
    const report = join(output, 'jscpd-report.json');
    return duplicationOutcome(
      root,
      existsSync(report) ? readFileSync(report, 'utf8') : undefined,
      result,
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
}
