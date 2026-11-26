import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Outcome } from '../gates/outcome.js';
import type { GateName, RunOptions } from '../gates/run.js';
import type { Manifest } from '../shared/manifest.js';
import type { checkTests, TestOptions } from '../tests/gate.js';
import type { HooksResult } from './hooks.js';
import { parseArgs } from './args.js';
import { check, commitMsg, format, hooks, syncTests, test as testCommand } from './commands.js';

type PackageRun = Awaited<ReturnType<typeof checkTests>>[number];

const TYPES = 'feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert';
const ALL_GATES = [
  'structure',
  'types',
  'lint',
  'format',
  'dead-code',
  'duplication',
  'tests',
  'diff',
];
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

function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-commands-'));
  made.push(root);
  writeAll(root, files);
  return root;
}

const MANIFEST_DATA: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O núcleo compartilhado do fixture.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const KERNEL = 'src/shared/kernel';
const SPEC = `${KERNEL}/double.business.unit.spec.ts`;
const CATEGORIES = { business: true, validation: false, contract: false };
const DEFINED = {
  version: 1,
  targets: { [`${KERNEL}/double.ts`]: { code: 'DOUBLE', categories: CATEGORIES, level: 'unit' } },
};
const CASES = { 'DOUBLE-BUS-U01': { spec: SPEC, assertions: 1 } };
const OLD = { 'OLD-BUS-U01': { spec: 'src/old.spec.ts', assertions: 2 } };

/** O app com um alvo do kernel, as definições e a baseline em dia. */
const APP: Readonly<Record<string, string>> = {
  '.quality/quality.json': json(MANIFEST_DATA),
  [`${KERNEL}/double.ts`]: 'export const double = (value: number): number => value * 2;\n',
  '.quality/tests/definitions.json': json(DEFINED),
  '.quality/tests/baseline.json': json({ version: 1, cases: CASES, mutation: {} }),
};

/** Roda um comando e devolve o código de saída e o que ele escreveu. */
async function run(command: (write: (text: string) => void) => number | Promise<number>) {
  const output: string[] = [];
  const code = await command((text) => output.push(text));
  return { code, output };
}

function readJson(root: string, path: string): unknown {
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

function outcome(name: string, status: Outcome['status'], detail: string): Outcome {
  return { name, status, detail, problems: [] };
}

const BROKEN: Outcome = {
  name: 'structure',
  status: 'fail',
  detail: '1 problema(s)',
  problems: [{ code: 'IMAGO-S001', location: '.quality/quality.json', message: 'M.', hint: 'H.' }],
};

/** Um dublê dos gates: avisa cada resultado dado, na ordem, e anota com o que foi chamado. */
function fakeGates(outcomes: readonly Outcome[]) {
  const calls: { names: readonly GateName[]; options: RunOptions }[] = [];
  const gates = (
    names: readonly GateName[],
    options: RunOptions,
    onDone: (done: Outcome) => void,
  ) => {
    calls.push({ names, options });
    outcomes.forEach(onDone);
    return Promise.resolve([...outcomes]);
  };
  return { gates, calls };
}

function runOptions(root: string, extra: Partial<RunOptions> = {}): RunOptions {
  return {
    root,
    manifest: MANIFEST_DATA,
    mutation: 'changed',
    base: undefined,
    diff: { kind: 'working', base: undefined },
    full: false,
    ...extra,
  };
}

describe('check', () => {
  test('[COMMAN-BUS-U01] refuses unknown gates, listing the known ones, without running any', async () => {
    const { gates, calls } = fakeGates([]);
    await expect(
      check(repository(APP), parseArgs(['lint', 'foo', 'bar']), () => {}, gates),
    ).rejects.toThrow(
      'Gate desconhecido: foo, bar (gates: structure, types, lint, format, dead-code, duplication, tests, diff).',
    );
    expect(calls).toStrictEqual([]);
  });

  test('[COMMAN-BUS-U02] refuses an unknown mutation scope', async () => {
    const { gates } = fakeGates([]);
    await expect(
      check(repository(APP), parseArgs(['--mutation', 'some']), () => {}, gates),
    ).rejects.toThrow('--mutation aceita off, changed ou all (não "some").');
  });

  test('[COMMAN-BUS-U03] runs only the named gates, mutating the changed files, and exits 0 when they pass', async () => {
    const root = repository(APP);
    const { gates, calls } = fakeGates([outcome('structure', 'pass', 'ok')]);
    expect(await run((write) => check(root, parseArgs(['structure']), write, gates))).toStrictEqual(
      { code: 0, output: ['✔ structure    ok', '\nTodos os gates passaram (1).'] },
    );
    expect(calls).toStrictEqual([{ names: ['structure'], options: runOptions(root) }]);
  });

  test('[COMMAN-BUS-U04] exits 1 and shows each problem when a gate fails', async () => {
    const root = repository(APP);
    const { gates } = fakeGates([outcome('types', 'pass', 'ok'), BROKEN]);
    expect(
      await run((write) => check(root, parseArgs(['types', 'structure']), write, gates)),
    ).toStrictEqual({
      code: 1,
      output: [
        '✔ types        ok',
        '✖ structure    1 problema(s)\n    IMAGO-S001  .quality/quality.json\n      M.\n      → H.',
        '\nReprovado em: structure.',
      ],
    });
  });

  test('[COMMAN-BUS-U05] passes the mutation scope, the base (also to the diff) and --full on', async () => {
    const root = repository(APP);
    const { gates, calls } = fakeGates([]);
    const args = parseArgs(['tests', '--mutation', 'off', '--base', 'main', '--full']);
    await run((write) => check(root, args, write, gates));
    expect(calls).toStrictEqual([
      {
        names: ['tests'],
        options: runOptions(root, {
          mutation: 'off',
          base: 'main',
          diff: { kind: 'working', base: 'main' },
          full: true,
        }),
      },
    ]);
  });

  test('[COMMAN-BUS-U06] without names every gate runs, in order; --full needs no value', async () => {
    const root = repository(APP);
    const { gates, calls } = fakeGates([]);
    await run((write) => check(root, parseArgs(['--full=sim']), write, gates));
    expect(calls).toStrictEqual([{ names: ALL_GATES, options: runOptions(root) }]);
  });
});

describe('syncTests', () => {
  const TOOL = {
    '.quality/quality.json': json({
      ...MANIFEST_DATA,
      tools: { mini: { folders: { '.': 'A pasta única da ferramenta.' } } },
    }),
    'tools/mini/src/square.ts': 'export const square = (value: number): number => value * value;\n',
  };

  test('[COMMAN-BUS-U09] adds the new targets of every package to its definitions', async () => {
    const root = repository({
      ...APP,
      ...TOOL,
      '.quality/tests/definitions.json': json({ version: 1, targets: {} }),
    });
    expect(await run((write) => syncTests(root, write))).toStrictEqual({
      code: 0,
      output: [`+ ${KERNEL}/double.ts`, '+ tools/mini/src/square.ts'],
    });
    expect(readJson(root, 'tools/mini/.quality/tests/definitions.json')).toStrictEqual({
      version: 1,
      targets: { 'src/square.ts': { code: 'SQUARE', categories: CATEGORIES, level: 'unit' } },
    });
  });

  test('[COMMAN-BUS-U10] removes the targets that no longer exist', async () => {
    const gone = { code: 'GONE', categories: CATEGORIES, level: 'unit' };
    const root = repository({
      ...APP,
      ...TOOL,
      '.quality/tests/definitions.json': json({
        version: 1,
        targets: {
          [`${KERNEL}/gone.ts`]: gone,
          [`${KERNEL}/double.ts`]: { ...gone, code: 'DOUBLE' },
        },
      }),
      'tools/mini/.quality/tests/definitions.json': json({
        version: 1,
        targets: { 'src/gone.ts': gone, 'src/square.ts': { ...gone, code: 'SQUARE' } },
      }),
    });
    expect(await run((write) => syncTests(root, write))).toStrictEqual({
      code: 0,
      output: [`- ${KERNEL}/gone.ts`, '- tools/mini/src/gone.ts'],
    });
    expect(readJson(root, '.quality/tests/definitions.json')).toStrictEqual(DEFINED);
  });
});

/** O pacote que o gate de testes devolve, por padrão o app limpo. */
function pkgRun(root: string, extra: Partial<PackageRun> = {}): PackageRun {
  return {
    pkg: { name: 'app', dir: '', root, vitestConfig: undefined, mutationConfig: undefined },
    problems: [],
    cases: CASES,
    mutations: [],
    failed: false,
    ...extra,
  };
}

/** Um dublê do gate de testes: devolve os pacotes dados e anota as opções. */
function fakeTests(runs: readonly PackageRun[]) {
  const options: TestOptions[] = [];
  const tests = (_root: string, _manifest: unknown, given: TestOptions) => {
    options.push(given);
    return Promise.resolve([...runs]);
  };
  return { tests, options };
}

function baselineWith(cases: Readonly<Record<string, unknown>>, mutation = {}): string {
  return json({ version: 1, cases, mutation });
}

describe('test', () => {
  test('[COMMAN-BUS-U11] runs every spec without comparing and records the cases, keeping the recorded scores', async () => {
    const score = { score: 90, mutants: 10, survived: 1 };
    const root = repository({
      ...APP,
      '.quality/tests/baseline.json': baselineWith({}, { [`${KERNEL}/double.ts`]: score }),
    });
    const { tests, options } = fakeTests([pkgRun(root)]);
    expect(
      await run((write) => testCommand(root, parseArgs(['--base', 'nope']), write, tests)),
    ).toStrictEqual({ code: 0, output: ['✔ app: 1 casos gravados'] });
    expect(options).toStrictEqual([
      { mutation: 'off', changed: new Map(), compareBaseline: false, scope: 'all' },
    ]);
    expect(readJson(root, '.quality/tests/baseline.json')).toStrictEqual({
      version: 1,
      cases: CASES,
      mutation: { [`${KERNEL}/double.ts`]: score },
    });
  });

  test('[COMMAN-BUS-U12] a lost case blocks the baseline', async () => {
    const recorded = baselineWith({ ...CASES, ...OLD });
    const root = repository({ ...APP, '.quality/tests/baseline.json': recorded });
    const { tests } = fakeTests([pkgRun(root)]);
    expect(await run((write) => testCommand(root, parseArgs([]), write, tests))).toStrictEqual({
      code: 1,
      output: ['    perda: o caso OLD-BUS-U01 (src/old.spec.ts) sumiu'],
    });
    expect(readFileSync(join(root, '.quality/tests/baseline.json'), 'utf8')).toBe(recorded);
  });

  test('[COMMAN-BUS-U13] --accept-losses records the baseline anyway', async () => {
    const root = repository({ ...APP, '.quality/tests/baseline.json': baselineWith(OLD) });
    const { tests } = fakeTests([pkgRun(root)]);
    expect(
      await run((write) => testCommand(root, parseArgs(['--accept-losses']), write, tests)),
    ).toStrictEqual({
      code: 0,
      output: ['    perda: o caso OLD-BUS-U01 (src/old.spec.ts) sumiu', '✔ app: 1 casos gravados'],
    });
    expect(readJson(root, '.quality/tests/baseline.json')).toStrictEqual({
      version: 1,
      cases: CASES,
      mutation: {},
    });
  });

  test('[COMMAN-BUS-U14] a problem is shown and nothing is recorded; neither is a failed run', async () => {
    const recorded = baselineWith({});
    const root = repository({ ...APP, '.quality/tests/baseline.json': recorded });
    const problem = { code: 'IMAGO-T012', location: SPEC, message: 'M.', hint: 'H.' };
    const { tests } = fakeTests([pkgRun(root, { problems: [problem] })]);
    expect(await run((write) => testCommand(root, parseArgs([]), write, tests))).toStrictEqual({
      code: 1,
      output: [`    IMAGO-T012  ${SPEC}\n      M.\n      → H.`],
    });
    const failed = fakeTests([pkgRun(root, { failed: true })]);
    expect(
      await run((write) => testCommand(root, parseArgs([]), write, failed.tests)),
    ).toStrictEqual({ code: 1, output: [] });
    expect(readFileSync(join(root, '.quality/tests/baseline.json'), 'utf8')).toBe(recorded);
  });

  test('[COMMAN-BUS-U15] the scores of whole files are recorded, those of changed lines only are not', async () => {
    const kept = { score: 70, mutants: 10, survived: 3 };
    const root = repository({
      ...APP,
      '.quality/tests/baseline.json': baselineWith(CASES, {
        'src/kept.ts': kept,
        'src/a.ts': kept,
      }),
    });
    const mutations = [
      { file: 'src/a.ts', partial: false, score: 90, mutants: 10, survived: 1, survivors: ['x'] },
      { file: 'src/b.ts', partial: true, score: 50, mutants: 2, survived: 1, survivors: ['y'] },
    ];
    const { tests, options } = fakeTests([pkgRun(root, { mutations })]);
    expect(
      await run((write) => testCommand(root, parseArgs(['--mutation', 'all']), write, tests)),
    ).toStrictEqual({ code: 0, output: ['✔ app: 1 casos gravados, 1 score(s) de mutação'] });
    expect(options.map((given) => given.mutation)).toStrictEqual(['all']);
    expect(readJson(root, '.quality/tests/baseline.json')).toStrictEqual({
      version: 1,
      cases: CASES,
      mutation: { 'src/kept.ts': kept, 'src/a.ts': { score: 90, mutants: 10, survived: 1 } },
    });
  });

  test('[COMMAN-BUS-U16] each package is recorded on its own, and any failure exits 1', async () => {
    const root = repository({
      ...APP,
      'tools/mini/.quality/tests/baseline.json': baselineWith({}),
    });
    const mini = join(root, 'tools/mini');
    const failing = pkgRun(mini, { failed: true });
    const { tests } = fakeTests([
      pkgRun(root),
      { ...failing, pkg: { ...failing.pkg, name: 'mini' } },
    ]);
    expect(await run((write) => testCommand(root, parseArgs([]), write, tests))).toStrictEqual({
      code: 1,
      output: ['✔ app: 1 casos gravados'],
    });
    const none = fakeTests([]);
    expect(await run((write) => testCommand(root, parseArgs([]), write, none.tests))).toStrictEqual(
      { code: 0, output: [] },
    );
  });

  test('[COMMAN-BUS-U17] --mutation changed passes the lines changed since the base, read from git', async () => {
    const root = repository(APP);
    execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'ignore' });
    const { tests, options } = fakeTests([]);
    await run((write) => testCommand(root, parseArgs(['--mutation', 'changed']), write, tests));
    expect(options.map((given) => [...given.changed])).toStrictEqual([
      [
        ['.quality/quality.json', 'all'],
        ['.quality/tests/baseline.json', 'all'],
        ['.quality/tests/definitions.json', 'all'],
        [`${KERNEL}/double.ts`, 'all'],
      ],
    ]);
    await expect(
      testCommand(root, parseArgs(['--mutation', 'changed', '--base', 'nope']), () => {}, tests),
    ).rejects.toThrow('Base desconhecida "nope": o git não compara a branch com ela.');
  });

  test('[COMMAN-BUS-U18] refuses an unknown mutation scope', async () => {
    const { tests } = fakeTests([]);
    await expect(
      testCommand(repository(APP), parseArgs(['--mutation', 'x']), () => {}, tests),
    ).rejects.toThrow('--mutation aceita off, changed ou all (não "x").');
  });
});

describe('format', () => {
  test('[COMMAN-BUS-U19] formats the repository with Prettier', async () => {
    const roots: string[] = [];
    const prettier = (root: string) => {
      roots.push(root);
      return Promise.resolve(true);
    };
    expect(await run((write) => format('/repo', write, prettier))).toStrictEqual({
      code: 0,
      output: ['✔ formatado'],
    });
    expect(roots).toStrictEqual(['/repo']);
  });

  test('[COMMAN-BUS-U20] exits 1 when Prettier fails', async () => {
    expect(
      await run((write) => format('/repo', write, () => Promise.resolve(false))),
    ).toStrictEqual({
      code: 1,
      output: ['✖ o Prettier falhou'],
    });
  });
});

function install(result: HooksResult) {
  return () => ({ result });
}

describe('hooks', () => {
  test('[COMMAN-BUS-U21] says when the folder is not a git repository', async () => {
    expect(await run((write) => hooks('/repo', write, install('not-a-repository')))).toStrictEqual({
      code: 0,
      output: ['– não é um repositório git: hooks não instalados'],
    });
  });

  test('[COMMAN-BUS-U22] says when the hooks were installed', async () => {
    expect(await run((write) => hooks('/repo', write, install('installed')))).toStrictEqual({
      code: 0,
      output: ['✔ hooks do git apontando para .quality/hooks'],
    });
  });

  test('[COMMAN-BUS-U23] warns when another tool owns core.hooksPath', async () => {
    expect(
      await run((write) =>
        hooks('/repo', write, () => ({ result: 'kept-other' as const, current: '.husky' })),
      ),
    ).toStrictEqual({
      code: 0,
      output: ['⚠ core.hooksPath já aponta para .husky: hooks do Imago não instalados'],
    });
  });

  test('[COMMAN-BUS-U24] installs in the given folder, by default with the real git', async () => {
    const roots: string[] = [];
    const recording = (root: string) => {
      roots.push(root);
      return { result: 'installed' as const };
    };
    await run((write) => hooks('/repo', write, recording));
    expect(roots).toStrictEqual(['/repo']);
    expect(await run((write) => hooks(repository({}), write))).toStrictEqual({
      code: 0,
      output: ['– não é um repositório git: hooks não instalados'],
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
