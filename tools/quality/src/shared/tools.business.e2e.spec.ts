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
  test('[TOOLS-BUS-E01] runs the prettier binary in the given folder', async () => {
    writeFileSync(join(cwd, 'a.ts'), 'const   a=1\n');
    const result = await runTool(cwd, 'prettier', ['a.ts']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('const a = 1;\n');
  }, 60_000);

  test('[TOOLS-BUS-E02] the arguments reach the prettier binary', async () => {
    const result = await runTool(cwd, 'prettier', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${versionOf('prettier')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-E03] runs the typescript compiler, tsc', async () => {
    const result = await runTool(cwd, 'typescript', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`Version ${versionOf('typescript')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-E04] runs the knip binary', async () => {
    const result = await runTool(cwd, 'knip', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${versionOf('knip')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-E05] runs the oxlint binary', async () => {
    const result = await runTool(cwd, 'oxlint', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`Version: ${versionOf('oxlint')}\n\n`);
  }, 60_000);

  test('[TOOLS-BUS-E06] runs the jscpd binary', async () => {
    const result = await runTool(cwd, 'jscpd', ['--version']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`jscpd ${versionOf('jscpd')}\n`);
  }, 60_000);

  test('[TOOLS-BUS-E07] a tool that exits with an error returns its status and output', async () => {
    writeFileSync(join(cwd, 'a.ts'), 'const   a=1\n');
    const result = await runTool(cwd, 'prettier', ['--check', 'a.ts']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(
      '[warn] a.ts\n[warn] Code style issues found in the above file. Run Prettier with --write to fix.\n',
    );
  }, 60_000);

  test('[TOOLS-BUS-E08] a tool that cannot start throws the spawn error', async () => {
    await expect(runTool(join(cwd, 'missing'), 'prettier', ['--version'])).rejects.toThrow(
      `spawn ${process.execPath} ENOENT`,
    );
  }, 60_000);
});
