import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { problem, type Problem } from '../shared/problem.js';
import { runTool } from '../shared/tools.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** Um bloco deste tamanho repetido literalmente em outro lugar é duplicação. */
const MIN_LINES = 10;
const MIN_TOKENS = 70;

interface Fragment {
  readonly name: string;
  readonly start: number;
  readonly end: number;
}

interface Clone {
  readonly firstFile: Fragment;
  readonly secondFile: Fragment;
  readonly lines: number;
}

function cloneProblems(root: string, clones: readonly Clone[]): Problem[] {
  return clones.map(({ firstFile: a, secondFile: b, lines }) =>
    problem(
      'duplicate',
      `${relative(root, a.name)}:${a.start}`,
      `As linhas ${a.start}-${a.end} repetem ${relative(root, b.name)}:${b.start}-${b.end} (${lines} linhas).`,
      'Reaproveite o código que já existe (uma função, um tipo) em vez de copiá-lo.',
    ),
  );
}

/** `duplication`: blocos repetidos (jscpd) em `dirs`, fora das specs e dos mocks. */
export function checkDuplication(root: string, dirs: readonly string[]): Outcome {
  const present = dirs.filter((dir) => existsSync(join(root, dir)));
  const output = mkdtempSync(join(tmpdir(), 'imago-jscpd-'));
  try {
    const args = [
      '--min-lines',
      String(MIN_LINES),
      '--min-tokens',
      String(MIN_TOKENS),
      '--absolute',
      '--format',
      'typescript,tsx',
      '--ignore',
      '**/node_modules/**,**/dist/**,**/*.spec.ts,**/*.spec.tsx,**/*.mock.ts',
      '--reporters',
      'json',
      '--output',
      output,
      ...present,
    ];
    const result = runTool(root, 'jscpd', args);
    const report = join(output, 'jscpd-report.json');
    if (!existsSync(report))
      throw new Error(`O jscpd falhou:\n${`${result.stdout}${result.stderr}`.trim()}`);
    const clones =
      (JSON.parse(readFileSync(report, 'utf8')) as { duplicates?: readonly Clone[] }).duplicates ??
      [];
    return outcomeOf(
      'duplication',
      cloneProblems(root, clones),
      `nenhum bloco de ${MIN_LINES}+ linhas repetido`,
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
}
