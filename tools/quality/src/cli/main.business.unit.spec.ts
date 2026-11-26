import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { main } from './main.js';

const TYPES = 'feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert';
const USAGE = `Uso: imago-quality <comando>
  check [gates…] [--mutation off|changed|all] [--base <ref>]
  pre-commit
  test [sync] [--accept-losses] [--mutation off|changed|all] [--base <ref>]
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
      packages: { shared: [], main: [], preload: [], renderer: [] },
    },
    tools: {},
  },
  null,
  2,
)}\n`;
const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-main-'));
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
    const root = repository({ '.imago/quality.json': MANIFEST, 'src/shared/kernel/a.ts': '' });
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

  test('[MAIN-BUS-U08] pre-commit reads the manifest of the repository', async () => {
    const root = repository({});
    expect(await cli(['pre-commit'], root)).toStrictEqual({
      code: 1,
      output: [`✖ ENOENT: no such file or directory, open '${join(root, '.imago/quality.json')}'`],
    });
  });

  test('[MAIN-BUS-U09] test sync updates the definitions', async () => {
    const root = repository({
      '.imago/quality.json': MANIFEST,
      'src/shared/kernel/double.ts':
        'export const double = (value: number): number => value * 2;\n',
    });
    expect(await cli(['test', 'sync', '--mutation', 'x'], root)).toStrictEqual({
      code: 0,
      output: ['+ src/shared/kernel/double.ts'],
    });
    expect(
      JSON.parse(readFileSync(join(root, '.imago/tests/definitions.json'), 'utf8')),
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

  test('[MAIN-BUS-U10] test without sync runs the specs with its options', async () => {
    expect(
      await cli(['test', '--mutation', 'x'], repository({ '.imago/quality.json': MANIFEST })),
    ).toStrictEqual({
      code: 1,
      output: ['✖ --mutation aceita off, changed ou all (não "x").'],
    });
  });

  test('[MAIN-BUS-U11] format formats the repository', async () => {
    const root = repository({ 'src/a.ts': 'export const a=1' });
    expect(await cli(['format'], root)).toStrictEqual({ code: 0, output: ['✔ formatado'] });
    expect(readFileSync(join(root, 'src/a.ts'), 'utf8')).toBe('export const a = 1;\n');
  }, 60_000);
});
