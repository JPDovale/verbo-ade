import { problem, type Problem } from '../shared/problem.js';
import { runTool } from '../shared/tools.js';
import { outcomeOf, type Outcome } from './outcome.js';

const LINE = /^(.+?):(\d+):\d+: (.*) \[(?:Error|Warning)\/(.+)\]$/;

/** A saída `unix` do oxlint como problemas (`arquivo:linha:coluna: mensagem [Error/regra]`). */
function parseLint(output: string): Problem[] {
  return output.split('\n').flatMap((line) => {
    const match = LINE.exec(line.trim());
    if (!match) return [];
    const [, file = '', row = '', message = '', rule = ''] = match;
    return [
      problem(
        rule,
        `${file}:${row}`,
        message,
        'Corrija o código; nenhuma regra é desligada por comentário.',
      ),
    ];
  });
}

/** `lint`: oxlint com o `.oxlintrc.json` da raiz, avisos contando como erro. */
export function checkLint(root: string): Outcome {
  const result = runTool(root, 'oxlint', ['--format', 'unix', '--deny-warnings', '.']);
  const problems = parseLint(result.stdout);
  if (result.status !== 0 && problems.length === 0)
    return outcomeOf(
      'lint',
      [
        problem(
          'oxlint',
          '.',
          `${result.stdout}${result.stderr}`.trim(),
          'Corrija o erro do oxlint.',
        ),
      ],
      '',
    );
  return outcomeOf('lint', problems, 'sem problemas de lint');
}
