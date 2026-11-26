import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { z } from 'zod';
import { runTool } from './tools.js';

let cwd = '';

const installed = z.object({ version: z.string() });

/** A versão instalada de uma dependência deste pacote. */
function versionOf(name: string): string {
  const file = join(import.meta.dirname, '../../node_modules', name, 'package.json');
  return installed.parse(JSON.parse(readFileSync(file, 'utf8'))).version;
}

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'imago-tools-'));
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

describe('runTool', () => {
  test('[TOOLS-BUS-U01] runs the prettier binary in the given folder', () => {
    writeFileSync(join(cwd, 'a.ts'), 'const   a=1\n');
    const result = runTool(cwd, 'prettier', ['a.ts']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('const a = 1;\n');
  }, 60_000);

  test('[TOOLS-BUS-U02] the arguments reach the prettier binary', () => {
    const result = runTool(cwd, 'prettier', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${versionOf('prettier')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-U03] runs the typescript compiler, tsc', () => {
    const result = runTool(cwd, 'typescript', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`Version ${versionOf('typescript')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-U04] runs the knip binary', () => {
    const result = runTool(cwd, 'knip', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${versionOf('knip')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-U05] runs the oxlint binary', () => {
    const result = runTool(cwd, 'oxlint', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`Version: ${versionOf('oxlint')}\n\n`);
  }, 60_000);

  test('[TOOLS-BUS-U06] runs the jscpd binary', () => {
    const result = runTool(cwd, 'jscpd', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`jscpd ${versionOf('jscpd')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-U07] a tool that exits with an error returns its status and output', () => {
    writeFileSync(join(cwd, 'a.ts'), 'const   a=1\n');
    const result = runTool(cwd, 'prettier', ['--check', 'a.ts']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      '[warn] a.ts\n[warn] Code style issues found in the above file. Run Prettier with --write to fix.\n',
    );
  }, 60_000);

  test('[TOOLS-BUS-U08] a tool that cannot start throws the spawn error', () => {
    expect(() => runTool(join(cwd, 'missing'), 'prettier', ['--version'])).toThrow(
      `spawnSync ${process.execPath} ENOENT`,
    );
  }, 60_000);
});
