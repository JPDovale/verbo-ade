import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { parseArgs } from './args.js';
import {
  check,
  commitMsg,
  format,
  hooks,
  preCommit,
  syncTests,
  test as testCommand,
} from './commands.js';

const VITEST = dirname(createRequire(import.meta.url).resolve('vitest/package.json'));
const TYPES = 'feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert';
const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function writeAll(root: string, files: Readonly<Record<string, string>>): void {
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
}

/** Um repositório em `<temp>/repo`, com o Vitest instalado em `<temp>/node_modules`. */
function repository(files: Readonly<Record<string, string>>): string {
  const parent = mkdtempSync(join(tmpdir(), 'imago-commands-'));
  made.push(parent);
  mkdirSync(join(parent, 'node_modules'));
  symlinkSync(VITEST, join(parent, 'node_modules', 'vitest'));
  const root = join(parent, 'repo');
  mkdirSync(root);
  writeAll(root, files);
  return root;
}

function gitIn(root: string, args: readonly string[]): void {
  execFileSync('git', args, { cwd: root, stdio: 'ignore' });
}

function commitAll(root: string): void {
  gitIn(root, ['init', '-q']);
  gitIn(root, ['add', '.']);
  gitIn(root, [
    '-c',
    'user.name=Imago',
    '-c',
    'user.email=imago@example.com',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-q',
    '-m',
    'init',
  ]);
}

function manifest(
  entries: Readonly<Record<string, string>>,
  tools: Readonly<Record<string, unknown>>,
) {
  return json({
    version: 1,
    app: {
      entries,
      folders: {
        'shared/kernel': { role: 'kernel', description: 'O núcleo compartilhado do fixture.' },
      },
      packages: { shared: [], main: [], preload: [], renderer: [] },
    },
    tools,
  });
}

const KERNEL = 'src/shared/kernel';
const SPEC = `${KERNEL}/double.business.unit.spec.ts`;
const CATEGORIES = { business: true, validation: false, contract: false };
const DEFINED = {
  version: 1,
  targets: { [`${KERNEL}/double.ts`]: { code: 'DOUBLE', categories: CATEGORIES, level: 'unit' } },
};
const DEFINITIONS = json(DEFINED);
const CASES = { 'DOUBLE-BUS-U01': { spec: SPEC, assertions: 1 } };

function specWith(title: string): string {
  return [
    'import { describe, expect, test } from "vitest";',
    'import { double } from "./double.js";',
    '',
    'describe("double", () => {',
    `  test("${title}", () => {`,
    '    expect(double(2)).toBe(4);',
    '  });',
    '});',
    '',
  ].join('\n');
}

const TSCONFIG = [
  '{',
  '  "compilerOptions": { "noEmit": true, "types": [] },',
  '  "include": ["src"],',
  '  "exclude": ["src/**/*.spec.ts"]',
  '}',
  '',
].join('\n');
const TOOL_TSCONFIG = '{ "compilerOptions": { "noEmit": true, "types": [] }, "files": ["x.ts"] }\n';

/** O bastante para os gates de tipos e de código morto passarem no fixture. */
const TOOLING: Readonly<Record<string, string>> = {
  'package.json': json({
    name: 'fixture',
    private: true,
    type: 'module',
    exports: `./${KERNEL}/double.ts`,
    devDependencies: { vitest: '5.1.1' },
  }),
  'tsconfig.node.json': TSCONFIG,
  'tsconfig.web.json': TSCONFIG,
  'tools/quality/package.json': json({ name: 'fixture-quality', private: true }),
  'tools/quality/tsconfig.json': TOOL_TSCONFIG,
  'tools/quality/tsconfig.spec.json': TOOL_TSCONFIG,
  'tools/quality/x.ts': 'export {};\n',
};

/** O app com um alvo do kernel e a sua spec, as definições e a baseline em dia. */
const APP: Readonly<Record<string, string>> = {
  '.imago/quality.json': manifest({}, {}),
  'vitest.config.mts': 'export default { test: { include: ["src/**/*.spec.ts"] } };\n',
  [`${KERNEL}/double.ts`]: 'export const double = (value: number): number => value * 2;\n',
  [SPEC]: specWith('[DOUBLE-BUS-U01] works'),
  '.imago/tests/definitions.json': DEFINITIONS,
  '.imago/tests/baseline.json': json({ version: 1, cases: CASES, mutation: {} }),
  ...TOOLING,
};

/** Roda um comando e devolve o código de saída e o que ele escreveu. */
async function run(command: (write: (text: string) => void) => number | Promise<number>) {
  const output: string[] = [];
  const code = await command((text) => output.push(text));
  return { code, output };
}

function heads(output: readonly string[]): string[] {
  return output.map((text) => text.split('\n')[0] ?? '');
}

function readJson(root: string, path: string): unknown {
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

describe('check', () => {
  test('[COMMAN-BUS-U01] refuses unknown gates, listing the known ones', async () => {
    await expect(
      check(repository(APP), parseArgs(['lint', 'foo', 'bar']), () => {}),
    ).rejects.toThrow(
      'Gate desconhecido: foo, bar (gates: structure, types, lint, format, dead-code, duplication, tests, diff).',
    );
  });

  test('[COMMAN-BUS-U02] refuses an unknown mutation scope', async () => {
    await expect(
      check(repository(APP), parseArgs(['--mutation', 'some']), () => {}),
    ).rejects.toThrow('--mutation aceita off, changed ou all (não "some").');
  });

  test('[COMMAN-BUS-U03] runs only the named gates and exits 0 when they pass', async () => {
    const root = repository(APP);
    expect(
      await run((write) => check(root, parseArgs(['structure', '--mutation', 'all']), write)),
    ).toStrictEqual({
      code: 0,
      output: ['✔ structure    a estrutura segue o manifesto', '\nTodos os gates passaram (1).'],
    });
  });

  test('[COMMAN-BUS-U04] exits 1 and shows each problem when a gate fails', async () => {
    const root = repository({
      ...APP,
      '.imago/quality.json': manifest(
        { 'src/main/index.ts': 'A montagem do processo principal.' },
        {},
      ),
    });
    expect(await run((write) => check(root, parseArgs(['structure']), write))).toStrictEqual({
      code: 1,
      output: [
        '✖ structure    1 problema(s)\n    IMAGO-S001  .imago/quality.json\n      A entrada src/main/index.ts está declarada, mas não existe.\n      → Remova a declaração, ou crie a entrada.',
        '\nReprovado em: structure.',
      ],
    });
  });

  test('[COMMAN-BUS-U05] mutates the changed files by default, so the base must be known', async () => {
    const root = repository(APP);
    expect(
      await run((write) => check(root, parseArgs(['tests', '--base', 'nope']), write)),
    ).toStrictEqual({
      code: 1,
      output: [
        '✖ tests        o gate não rodou\n    gate-error  tests\n      Base desconhecida "nope": o git não compara a branch com ela.\n      → Corrija o erro acima e rode de novo.',
        '\nReprovado em: tests.',
      ],
    });
  });

  test('[COMMAN-BUS-U06] --mutation off runs the specs without looking at the base', async () => {
    const root = repository(APP);
    const args = parseArgs(['tests', '--mutation', 'off', '--base', 'nope']);
    expect(await run((write) => check(root, args, write))).toStrictEqual({
      code: 0,
      output: ['✔ tests        1 casos', '\nTodos os gates passaram (1).'],
    });
  }, 60_000);

  test('[COMMAN-BUS-U07] the diff gate compares the working tree with the given base', async () => {
    const root = repository(APP);
    commitAll(root);
    const args = parseArgs(['diff', '--base', 'nope', '--mutation', 'changed']);
    expect(await run((write) => check(root, args, write))).toStrictEqual({
      code: 1,
      output: [
        '✖ diff         o gate não rodou\n    gate-error  diff\n      O git não compara com a base "nope".\n      → Corrija o erro acima e rode de novo.',
        '\nReprovado em: diff.',
      ],
    });
  });

  test('[COMMAN-BUS-U08] without a base the diff gate sees what is not staged', async () => {
    const root = repository(APP);
    commitAll(root);
    writeAll(root, { '.imago/hooks/pre-commit': '#!/bin/sh\n' });
    expect(
      heads((await run((write) => check(root, parseArgs(['diff']), write))).output),
    ).toStrictEqual(['✖ diff         1 problema(s)', '']);
  });

  test('[COMMAN-BUS-U09] without names every gate runs', async () => {
    const root = repository(APP);
    const result = await run((write) => check(root, parseArgs([]), write));
    expect({ code: result.code, output: heads(result.output) }).toStrictEqual({
      code: 1,
      output: [
        '✔ structure    a estrutura segue o manifesto',
        '✔ types        sem erros de tipo',
        '✔ lint         sem problemas de lint',
        '✔ format       tudo formatado',
        '✔ dead-code    nenhum arquivo, export ou dependência sem uso',
        '✔ duplication  nenhum bloco de 10+ linhas repetido',
        '✔ tests        1 casos',
        '✖ diff         o gate não rodou',
        '',
      ],
    });
    expect(result.output.at(-1)).toBe('\nReprovado em: diff.');
  }, 120_000);
});

describe('preCommit', () => {
  test('[COMMAN-BUS-U10] runs every gate, without mutation, with the diff policy on what is staged', async () => {
    const root = repository(APP);
    commitAll(root);
    writeAll(root, { '.imago/hooks/pre-commit': '#!/bin/sh\n' });
    const result = await run((write) => preCommit(root, write));
    expect({ code: result.code, output: heads(result.output) }).toStrictEqual({
      code: 0,
      output: [
        '✔ structure    a estrutura segue o manifesto',
        '✔ types        sem erros de tipo',
        '✔ lint         sem problemas de lint',
        '✔ format       tudo formatado',
        '✔ dead-code    nenhum arquivo, export ou dependência sem uso',
        '✔ duplication  nenhum bloco de 10+ linhas repetido',
        '✔ tests        1 casos',
        '✔ diff         nada a revisar',
        '',
      ],
    });
    expect(result.output.at(-1)).toBe('\nTodos os gates passaram (8).');
  }, 120_000);
  test('[COMMAN-BUS-U11] a staged change the policy blocks fails the commit', async () => {
    const root = repository(APP);
    commitAll(root);
    writeAll(root, { '.imago/hooks/pre-commit': '#!/bin/sh\n' });
    gitIn(root, ['add', '.imago/hooks/pre-commit']);
    const result = await run((write) => preCommit(root, write));
    expect({ code: result.code, diff: heads(result.output).at(-2) }).toStrictEqual({
      code: 1,
      diff: '✖ diff         1 problema(s)',
    });
    expect(result.output.at(-1)).toBe('\nReprovado em: diff.');
  }, 120_000);
});

describe('syncTests', () => {
  const TOOL = {
    '.imago/quality.json': manifest(
      {},
      { mini: { folders: { '.': 'A pasta única da ferramenta.' } } },
    ),
    'tools/mini/src/square.ts': 'export const square = (value: number): number => value * value;\n',
  };

  test('[COMMAN-BUS-U12] adds the new targets of every package to its definitions', async () => {
    const root = repository({
      ...APP,
      ...TOOL,
      '.imago/tests/definitions.json': json({ version: 1, targets: {} }),
    });
    expect(await run((write) => syncTests(root, write))).toStrictEqual({
      code: 0,
      output: [`+ ${KERNEL}/double.ts`, '+ tools/mini/src/square.ts'],
    });
    expect(readJson(root, 'tools/mini/.imago/tests/definitions.json')).toStrictEqual({
      version: 1,
      targets: { 'src/square.ts': { code: 'SQUARE', categories: CATEGORIES, level: 'unit' } },
    });
  });

  test('[COMMAN-BUS-U13] removes the targets that no longer exist', async () => {
    const gone = { code: 'GONE', categories: CATEGORIES, level: 'unit' };
    const root = repository({
      ...APP,
      ...TOOL,
      '.imago/tests/definitions.json': json({
        version: 1,
        targets: {
          [`${KERNEL}/gone.ts`]: gone,
          [`${KERNEL}/double.ts`]: { ...gone, code: 'DOUBLE' },
        },
      }),
      'tools/mini/.imago/tests/definitions.json': json({
        version: 1,
        targets: { 'src/gone.ts': gone, 'src/square.ts': { ...gone, code: 'SQUARE' } },
      }),
    });
    expect(await run((write) => syncTests(root, write))).toStrictEqual({
      code: 0,
      output: [`- ${KERNEL}/gone.ts`, '- tools/mini/src/gone.ts'],
    });
    expect(readJson(root, '.imago/tests/definitions.json')).toStrictEqual(DEFINED);
  });
});

describe('test', () => {
  test('[COMMAN-BUS-U14] records the cases in the baseline, keeping the recorded scores', async () => {
    const score = { score: 90, mutants: 10, survived: 1 };
    const root = repository({
      ...APP,
      '.imago/tests/baseline.json': json({
        version: 1,
        cases: {},
        mutation: { [`${KERNEL}/double.ts`]: score },
      }),
    });
    expect(
      await run((write) => testCommand(root, parseArgs(['--base', 'nope']), write)),
    ).toStrictEqual({
      code: 0,
      output: ['✔ app: 1 casos gravados'],
    });
    expect(readJson(root, '.imago/tests/baseline.json')).toStrictEqual({
      version: 1,
      cases: CASES,
      mutation: { [`${KERNEL}/double.ts`]: score },
    });
  }, 60_000);

  test('[COMMAN-BUS-U15] a lost case blocks the baseline', async () => {
    const recorded = json({
      version: 1,
      cases: { ...CASES, 'OLD-BUS-U01': { spec: 'src/old.spec.ts', assertions: 2 } },
      mutation: {},
    });
    const root = repository({ ...APP, '.imago/tests/baseline.json': recorded });
    expect(await run((write) => testCommand(root, parseArgs([]), write))).toStrictEqual({
      code: 1,
      output: ['    perda: o caso OLD-BUS-U01 (src/old.spec.ts) sumiu'],
    });
    expect(readFileSync(join(root, '.imago/tests/baseline.json'), 'utf8')).toBe(recorded);
  }, 60_000);

  test('[COMMAN-BUS-U16] --accept-losses records the baseline anyway', async () => {
    const recorded = json({
      version: 1,
      cases: { ...CASES, 'OLD-BUS-U01': { spec: 'src/old.spec.ts', assertions: 2 } },
      mutation: {},
    });
    const root = repository({ ...APP, '.imago/tests/baseline.json': recorded });
    expect(
      await run((write) => testCommand(root, parseArgs(['--accept-losses']), write)),
    ).toStrictEqual({
      code: 0,
      output: ['    perda: o caso OLD-BUS-U01 (src/old.spec.ts) sumiu', '✔ app: 1 casos gravados'],
    });
    expect(readJson(root, '.imago/tests/baseline.json')).toStrictEqual({
      version: 1,
      cases: CASES,
      mutation: {},
    });
  }, 60_000);

  test('[COMMAN-BUS-U17] a spec problem is shown and nothing is recorded', async () => {
    const root = repository({
      ...APP,
      [SPEC]: specWith('works'),
      '.imago/tests/baseline.json': json({ version: 1, cases: {}, mutation: {} }),
    });
    expect(await run((write) => testCommand(root, parseArgs([]), write))).toStrictEqual({
      code: 1,
      output: [
        `    IMAGO-T012  ${SPEC}:5\n      O caso "works" não começa com o ID [DOUBLE-BUS-UNN].\n      → Comece o título com [DOUBLE-BUS-U01], [DOUBLE-BUS-U02]…`,
      ],
    });
    expect(readJson(root, '.imago/tests/baseline.json')).toStrictEqual({
      version: 1,
      cases: {},
      mutation: {},
    });
  }, 60_000);

  test('[COMMAN-BUS-U18] --mutation changed needs a base known to git', async () => {
    const root = repository(APP);
    await expect(
      testCommand(root, parseArgs(['--mutation', 'changed', '--base', 'nope']), () => {}),
    ).rejects.toThrow('Base desconhecida "nope": o git não compara a branch com ela.');
  });

  test('[COMMAN-BUS-U19] refuses an unknown mutation scope', async () => {
    await expect(
      testCommand(repository(APP), parseArgs(['--mutation', 'x']), () => {}),
    ).rejects.toThrow('--mutation aceita off, changed ou all (não "x").');
  });
});

describe('format', () => {
  test('[COMMAN-BUS-U20] formats every file with Prettier', async () => {
    const root = repository({ 'src/a.ts': "export const a='x'" });
    expect(await run((write) => format(root, write))).toStrictEqual({
      code: 0,
      output: ['✔ formatado'],
    });
    expect(readFileSync(join(root, 'src/a.ts'), 'utf8')).toBe('export const a = "x";\n');
  }, 60_000);

  test('[COMMAN-BUS-U21] exits 1 when Prettier fails', async () => {
    const root = repository({ 'src/a.ts': 'export const = ;\n' });
    expect(await run((write) => format(root, write))).toStrictEqual({
      code: 1,
      output: ['✖ o Prettier falhou'],
    });
  }, 60_000);
});

describe('hooks', () => {
  test('[COMMAN-BUS-U22] says when the folder is not a git repository', async () => {
    expect(await run((write) => hooks(repository({}), write))).toStrictEqual({
      code: 0,
      output: ['– não é um repositório git: hooks não instalados'],
    });
  });

  test('[COMMAN-BUS-U23] installs the hooks in a git repository', async () => {
    const root = repository({});
    gitIn(root, ['init', '-q']);
    expect(await run((write) => hooks(root, write))).toStrictEqual({
      code: 0,
      output: ['✔ hooks do git apontando para .imago/hooks'],
    });
  });

  test('[COMMAN-BUS-U24] warns when another tool owns core.hooksPath', async () => {
    const root = repository({});
    gitIn(root, ['init', '-q']);
    gitIn(root, ['config', 'core.hooksPath', '.husky']);
    expect(await run((write) => hooks(root, write))).toStrictEqual({
      code: 0,
      output: ['⚠ core.hooksPath já aponta para .husky: hooks do Imago não instalados'],
    });
  });
});

describe('commitMsg', () => {
  test('[COMMAN-BUS-U25] a conventional message passes silently', async () => {
    const root = repository({ MSG: 'feat: abre uma sessão\n' });
    expect(await run((write) => commitMsg(join(root, 'MSG'), write))).toStrictEqual({
      code: 0,
      output: [],
    });
  });

  test('[COMMAN-BUS-U26] any other message fails with an example', async () => {
    const root = repository({ MSG: 'wip\n' });
    expect(await run((write) => commitMsg(join(root, 'MSG'), write))).toStrictEqual({
      code: 1,
      output: [
        `✖ A primeira linha "wip" não segue Conventional Commits (${TYPES}).\n  → Exemplo: feat(agents): abre uma sessão de agente por projeto`,
      ],
    });
  });
});
