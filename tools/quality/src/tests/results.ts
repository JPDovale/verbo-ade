import { relative } from 'node:path';
import { problem, type Problem } from '../shared/problem.js';
import type { TestPackage } from './packages.js';

export interface CaseResult {
  readonly spec: string;
  readonly title: string;
  readonly status: string;
  readonly failure: string;
}

/** O relatório JSON do Vitest (`--reporter=json`), só com o que o gate lê. */
export interface VitestReport {
  readonly testResults?: readonly {
    readonly name: string;
    readonly status?: string;
    readonly message?: string;
    readonly assertionResults?: readonly {
      readonly title: string;
      readonly status: string;
      readonly failureMessages?: readonly string[];
    }[];
  }[];
}

/**
 * Os argumentos do Vitest: todas as specs (`run`), ou só as que dependem dos arquivos dados
 * (`related`, pelo grafo de imports); o config do pacote, ou as specs de `src`.
 */
export function vitestArgs(
  pkg: TestPackage,
  output: string,
  related?: readonly string[],
): string[] {
  const scope = pkg.vitestConfig === undefined ? ['--dir', 'src'] : ['--config', pkg.vitestConfig];
  const mode =
    related === undefined ? ['run'] : ['related', ...related, '--run', '--passWithNoTests'];
  return [...mode, ...scope, '--reporter=json', `--outputFile=${output}`];
}

/** Os casos do relatório do Vitest, com a spec relativa ao pacote. */
export function caseResults(root: string, report: VitestReport): CaseResult[] {
  return (report.testResults ?? []).flatMap((file) => {
    const spec = relative(root, file.name).split('\\').join('/');
    const cases = (file.assertionResults ?? []).map((item) => ({
      spec,
      title: item.title,
      status: item.status,
      failure: (item.failureMessages ?? []).join('\n'),
    }));
    return cases.length === 0 && file.status === 'failed'
      ? [{ spec, title: '(arquivo)', status: 'failed', failure: file.message ?? '' }]
      : cases;
  });
}

/** IMAGO-T014: todo caso passa. */
export function failureProblems(prefix: string, results: readonly CaseResult[]): Problem[] {
  return results
    .filter((item) => item.status !== 'passed')
    .map((item) =>
      problem(
        'IMAGO-T014',
        `${prefix}${item.spec}`,
        `O caso "${item.title}" ${item.status === 'failed' ? 'falhou' : `não passou (${item.status})`}: ${item.failure.split('\n')[0] ?? ''}`,
        'Corrija o código (ou a spec, se ela estiver errada).',
      ),
    );
}
