import { problem, type Problem } from '../shared/problem.js';
import { runTool } from '../shared/tools.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** Os arquivos que o `prettier --check` acusa (`[warn] arquivo`). */
function parseUnformatted(output: string): Problem[] {
  return output
    .split('\n')
    .map((line) => /^\[warn\] (.+)$/.exec(line.trim())?.[1])
    .filter((file): file is string => file !== undefined && !file.startsWith('Code style issues'))
    .map((file) => problem('format', file, 'O arquivo não está formatado.', 'Rode `pnpm format`.'));
}

/** `format`: o Prettier com o `.prettierrc.json` da raiz; uma falha sem arquivo acusado é um erro dele. */
export function checkFormat(root: string): Outcome {
  const result = runTool(root, 'prettier', ['--check', '.']);
  if (result.status === 0) return outcomeOf('format', [], 'tudo formatado');
  const output = `${result.stdout}${result.stderr}`;
  const problems = parseUnformatted(output);
  return outcomeOf(
    'format',
    problems.length > 0
      ? problems
      : [problem('prettier', '.', output.trim(), 'Corrija o erro do Prettier.')],
    'tudo formatado',
  );
}

/** `pnpm format`: formata tudo. */
export function writeFormat(root: string): boolean {
  return runTool(root, 'prettier', ['--write', '--log-level', 'warn', '.']).status === 0;
}
