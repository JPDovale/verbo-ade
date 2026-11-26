import { problem, type Problem } from '../shared/problem.js';
import { runTool } from '../shared/tools.js';
import { outcomeOf, type Outcome } from './outcome.js';

/** Os projetos do TypeScript: os do app (com as specs) e os da ferramenta (código e specs). */
const PROJECTS: readonly (readonly string[])[] = [
  ['--noEmit', '-p', 'tsconfig.node.json'],
  ['--noEmit', '-p', 'tsconfig.web.json'],
  ['-b', 'tools/quality'],
  ['--noEmit', '-p', 'tools/quality/tsconfig.spec.json'],
];

const DIAGNOSTIC = /^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/;

/** Os erros do `tsc` como problemas (`arquivo(linha,coluna): error TSxxxx: …`). */
function parseDiagnostics(output: string): Problem[] {
  return output.split('\n').flatMap((line) => {
    const match = DIAGNOSTIC.exec(line.trim());
    if (!match) return [];
    const [, file = '', row = '', code = '', message = ''] = match;
    return [problem(code, `${file}:${row}`, message, 'Corrija o tipo (sem cast, sem @ts-…).')];
  });
}

/** `types`: o TypeScript em todos os projetos. */
export function checkTypes(root: string): Outcome {
  const problems = PROJECTS.flatMap((args) => {
    const result = runTool(root, 'typescript', args);
    if (result.status === 0) return [];
    const found = parseDiagnostics(`${result.stdout}${result.stderr}`);
    return found.length > 0
      ? found
      : [
          problem(
            'tsc',
            args.join(' '),
            `${result.stdout}${result.stderr}`.trim(),
            'Corrija o erro do TypeScript.',
          ),
        ];
  });
  return outcomeOf('types', problems, 'sem erros de tipo');
}
