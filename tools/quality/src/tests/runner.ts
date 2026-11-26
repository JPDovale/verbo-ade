import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { specEnv } from '../shared/config/env.js';
import type { TestPackage } from './packages.js';
import { caseResults, vitestArgs, type CaseResult, type VitestReport } from './results.js';

/** O binário do Vitest instalado no pacote (o app e cada ferramenta têm o seu). */
function vitestBin(pkg: TestPackage): string {
  const require = createRequire(join(pkg.root, 'package.json'));
  return join(require.resolve('vitest/package.json'), '..', 'vitest.mjs');
}

/** Roda as specs do pacote (todas, ou as relacionadas aos arquivos dados) e devolve cada caso. */
export function runSpecs(
  pkg: TestPackage,
  related?: readonly string[],
  env: Readonly<Record<string, string | undefined>> = specEnv(),
): CaseResult[] {
  const output = mkdtempSync(join(tmpdir(), 'imago-vitest-'));
  const file = join(output, 'report.json');
  try {
    const result = spawnSync(
      process.execPath,
      [vitestBin(pkg), ...vitestArgs(pkg, file, related)],
      { cwd: pkg.root, env, encoding: 'utf8', maxBuffer: 1 << 28 },
    );
    if (result.error) throw result.error;
    const report = JSON.parse(readFileSync(file, 'utf8')) as VitestReport;
    return caseResults(pkg.root, report);
  } catch (error) {
    throw new Error(
      `O Vitest não rodou em ${pkg.name}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
}
