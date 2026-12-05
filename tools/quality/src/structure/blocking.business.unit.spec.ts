import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { blockingProblems } from './blocking.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(path: string, code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-blocking-'));
  roots.push(root);
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), code);
  return readSource(root, path);
}

const HINT =
  'Um processo síncrono trava o servidor inteiro enquanto roda: use a versão assíncrona (execFile, spawn) com prazo (`timeout`), atrás de um provider. Uma chamada síncrona curta só existe na montagem, sempre com prazo.';

const FILE = 'src/server/shared/providers/git/adapters/exec-file.adapter.ts';

describe('blockingProblems', () => {
  test('[BLOCKI-BUS-U01] a blocking process call imported from child_process is reported where it comes in', () => {
    const source = sourceOf(
      FILE,
      [
        "import { execFile, execFileSync, spawnSync as run } from 'node:child_process';",
        "import { execSync } from 'child_process';",
        "const out = execFile('git', ['status']);",
        '',
      ].join('\n'),
    );
    expect(blockingProblems(source)).toStrictEqual([
      {
        code: 'VERBO-S026',
        location: `${FILE}:1`,
        message: 'O código chama execFileSync, que segura o processo até o programa sair.',
        hint: HINT,
      },
      {
        code: 'VERBO-S026',
        location: `${FILE}:1`,
        message: 'O código chama spawnSync, que segura o processo até o programa sair.',
        hint: HINT,
      },
      {
        code: 'VERBO-S026',
        location: `${FILE}:2`,
        message: 'O código chama execSync, que segura o processo até o programa sair.',
        hint: HINT,
      },
    ]);
  });

  test('[BLOCKI-BUS-U02] a blocking call read from a namespace is reported at its line', () => {
    const source = sourceOf(
      FILE,
      [
        "import * as cp from 'node:child_process';",
        "const out = cp.execSync('ls');",
        "const fine = cp.spawn('ls');",
        "const other = tools['execSync'];",
        '',
      ].join('\n'),
    );
    expect(blockingProblems(source)).toStrictEqual([
      {
        code: 'VERBO-S026',
        location: `${FILE}:2`,
        message: 'O código chama execSync, que segura o processo até o programa sair.',
        hint: HINT,
      },
    ]);
  });

  test('[BLOCKI-BUS-U03] the same names from another module and the async calls pass', () => {
    const source = sourceOf(
      FILE,
      [
        "import { execFileSync } from './fake';",
        "import { execFile, spawn } from 'node:child_process';",
        "spawn('git', []);",
        '',
      ].join('\n'),
    );
    expect(blockingProblems(source)).toStrictEqual([]);
  });
});
