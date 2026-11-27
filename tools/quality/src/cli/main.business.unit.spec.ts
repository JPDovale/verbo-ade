import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { main } from './main.js';

const TYPES = 'feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert';
const USAGE = `Uso: verbo-quality <comando>
  check [gates…] [--full] [--base <ref>]
  test [sync] [--accept-losses]
  format
  hooks
  commit-msg <arquivo>`;
const MANIFEST = `${JSON.stringify(
  {
    version: 1,
    app: {
      entries: {},
      folders: {
        'shared/kernel': { role: 'kernel', description: 'O núcleo compartilhado do fixture.' },
      },
      packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    },
    tools: {},
  },
  null,
  2,
)}\n`;
/** Um Vitest de mentira: grava um relatório sem specs onde o gate pediu. */
const FAKE_VITEST = [
  "import { writeFileSync } from 'node:fs';",
  "const output = process.argv.find((arg) => arg.startsWith('--outputFile=')) ?? '';",
  "writeFileSync(output.slice('--outputFile='.length), JSON.stringify({ testResults: [] }));",
].join('\n');
const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-main-'));
  made.push(root);
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

/** Roda a linha de comando e devolve o código de saída e o que ela escreveu. */
async function cli(argv: readonly string[], root: string) {
  const output: string[] = [];
  const code = await main(argv, root, (text) => output.push(text));
  return { code, output };
}

describe('main', () => {
  test('[MAIN-BUS-U01] without a command shows the usage and exits 0', async () => {
    expect(await cli([], repository({}))).toStrictEqual({ code: 0, output: [USAGE] });
  });

  test('[MAIN-BUS-U02] an unknown command shows the usage and exits 1', async () => {
    expect(await cli(['deploy'], repository({}))).toStrictEqual({ code: 1, output: [USAGE] });
  });

  test('[MAIN-BUS-U03] commit-msg checks the given file', async () => {
    const root = repository({ MSG: 'wip\n', OK: 'fix: corrige\n' });
    expect(await cli(['commit-msg', join(root, 'OK')], root)).toStrictEqual({
      code: 0,
      output: [],
    });
    expect(await cli(['commit-msg', join(root, 'MSG')], root)).toStrictEqual({
      code: 1,
      output: [
        `✖ A primeira linha "wip" não segue Conventional Commits (${TYPES}).\n  → Exemplo: feat(agents): abre uma sessão de agente por projeto`,
      ],
    });
  });

  test('[MAIN-BUS-U04] a command that throws prints the error and exits 1', async () => {
    expect(await cli(['commit-msg'], repository({}))).toStrictEqual({
      code: 1,
      output: ["✖ ENOENT: no such file or directory, open ''"],
    });
  });

  test('[MAIN-BUS-U05] hooks installs the git hooks', async () => {
    expect(await cli(['hooks'], repository({}))).toStrictEqual({
      code: 0,
      output: ['– não é um repositório git: hooks não instalados'],
    });
  });

  test('[MAIN-BUS-U06] check runs the gates named after it', async () => {
    const root = repository({ '.quality/quality.json': MANIFEST, 'src/shared/kernel/a.ts': '' });
    expect(await cli(['check', 'structure'], root)).toStrictEqual({
      code: 0,
      output: ['✔ structure    a estrutura segue o manifesto', '\nTodos os gates passaram (1).'],
    });
  });

  test('[MAIN-BUS-U07] check passes its options on', async () => {
    expect(await cli(['check', 'structure', 'nope'], repository({}))).toStrictEqual({
      code: 1,
      output: [
        '✖ Gate desconhecido: nope (gates: structure, types, lint, format, dead-code, duplication, tests, diff).',
      ],
    });
  });

  test('[MAIN-BUS-U09] test sync updates the definitions', async () => {
    const root = repository({
      '.quality/quality.json': MANIFEST,
      'src/shared/kernel/double.ts':
        'export const double = (value: number): number => value * 2;\n',
    });
    expect(await cli(['test', 'sync', '--accept-losses'], root)).toStrictEqual({
      code: 0,
      output: ['+ src/shared/kernel/double.ts'],
    });
    expect(
      JSON.parse(readFileSync(join(root, '.quality/tests/definitions.json'), 'utf8')),
    ).toStrictEqual({
      version: 1,
      targets: {
        'src/shared/kernel/double.ts': {
          code: 'DOUBLE',
          categories: { business: true, validation: false, contract: false },
          level: 'unit',
        },
      },
    });
  });

  test('[MAIN-BUS-U10] test without sync runs the specs and records the baseline', async () => {
    const root = repository({
      '.quality/quality.json': MANIFEST,
      'node_modules/vitest/package.json': '{ "name": "vitest" }\n',
      'node_modules/vitest/vitest.mjs': FAKE_VITEST,
    });
    expect(await cli(['test'], root)).toStrictEqual({
      code: 0,
      output: ['✔ app: 0 casos gravados'],
    });
  });

  test('[MAIN-BUS-U11] format formats the repository', async () => {
    const root = repository({ 'src/a.ts': 'export const a=1' });
    expect(await cli(['format'], root)).toStrictEqual({ code: 0, output: ['✔ formatado'] });
    expect(readFileSync(join(root, 'src/a.ts'), 'utf8')).toBe('export const a = 1;\n');
  }, 60_000);
});
