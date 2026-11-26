import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { specEnv } from '../shared/config/env.js';
import { problem, type Problem } from '../shared/problem.js';
import type { TestPackage } from './packages.js';

export interface CaseResult {
  readonly spec: string;
  readonly title: string;
  readonly status: string;
  readonly failure: string;
}

interface VitestReport {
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

/** O binário do Vitest instalado no pacote (o app e cada ferramenta têm o seu). */
function vitestBin(pkg: TestPackage): string {
  const require = createRequire(join(pkg.root, 'package.json'));
  return join(require.resolve('vitest/package.json'), '..', 'vitest.mjs');
}

/** Os argumentos do Vitest: o config do pacote, ou as specs de `src`. */
function vitestArgs(pkg: TestPackage, output: string): string[] {
  const scope = pkg.vitestConfig === undefined ? ['--dir', 'src'] : ['--config', pkg.vitestConfig];
  return ['run', ...scope, '--reporter=json', `--outputFile=${output}`];
}

/** Os casos do relatório do Vitest, com a spec relativa ao pacote. */
function caseResults(pkg: TestPackage, report: VitestReport): CaseResult[] {
  return (report.testResults ?? []).flatMap((file) => {
    const spec = relative(pkg.root, file.name).split('\\').join('/');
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

/** Roda as specs do pacote e devolve cada caso com o resultado. */
export function runSpecs(
  pkg: TestPackage,
  env: Readonly<Record<string, string | undefined>> = specEnv(),
): CaseResult[] {
  const output = mkdtempSync(join(tmpdir(), 'imago-vitest-'));
  const file = join(output, 'report.json');
  try {
    const result = spawnSync(process.execPath, [vitestBin(pkg), ...vitestArgs(pkg, file)], {
      cwd: pkg.root,
      env,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
    if (result.error) throw result.error;
    const report = JSON.parse(readFileSync(file, 'utf8')) as VitestReport;
    return caseResults(pkg, report);
  } catch (error) {
    throw new Error(
      `O Vitest não rodou em ${pkg.name}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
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
