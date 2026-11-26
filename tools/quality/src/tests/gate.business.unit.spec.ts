import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { checkTests, type TestOptions } from './gate.js';
import type { TestPackage } from './packages.js';
import type { CaseResult } from './results.js';
import type { FileMutation, MutationTarget } from './scores.js';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function fixture(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-gate-'));
  dirs.push(root);
  Object.entries(files).forEach(([file, code]) => {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), code);
  });
  return root;
}

function manifest(tools: Manifest['tools'] = {}): Manifest {
  return {
    version: 1,
    app: {
      entries: {},
      folders: {
        'main/shared/config': { role: 'config', description: 'As variáveis de ambiente.' },
      },
      packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    },
    tools,
  };
}

const CONFIG = 'src/main/shared/config';
const ENV = `${CONFIG}/env.ts`;
const ENV_SPEC = `${CONFIG}/env.business.unit.spec.ts`;

function definitions(codes: Readonly<Record<string, string>>, level = 'unit'): string {
  const targets = Object.fromEntries(
    Object.entries(codes).map(([file, code]) => [
      file,
      { code, categories: { business: true, validation: false, contract: false }, level },
    ]),
  );
  return JSON.stringify({ version: 1, targets });
}

function baseline(
  cases: Readonly<Record<string, { spec: string; assertions: number }>>,
  mutation: Readonly<Record<string, { score: number; mutants: number; survived: number }>> = {},
): string {
  return JSON.stringify({ version: 1, cases, mutation });
}

function spec(from: string, name: string, cases: readonly string[]): string {
  return [
    "import { expect, test } from 'vitest';",
    `import { ${name} } from '${from}';`,
    ...cases,
  ].join('\n');
}

const DOUBLE = 'export function double(n: number): number {\n  return n * 2;\n}\n';
const PASSING = "test('[ENV-BUS-U01] dobra', () => { expect(double(2)).toBe(4); });";
const CASES = { 'ENV-BUS-U01': { spec: ENV_SPEC, assertions: 1 } };

/** O app limpo: um config com a sua spec, definição e baseline. */
const APP = {
  [ENV]: DOUBLE,
  [ENV_SPEC]: spec('./env.js', 'double', [PASSING]),
  '.quality/tests/definitions.json': definitions({ [ENV]: 'ENV' }),
  '.quality/tests/baseline.json': baseline(CASES),
};

/** A ferramenta `kit`, limpa, com um alvo e a sua spec. */
const KIT = {
  'tools/kit/vitest.config.mts': 'export default {};\n',
  'tools/kit/src/calc.ts': DOUBLE,
  'tools/kit/src/calc.business.unit.spec.ts': spec('./calc.js', 'double', [
    "test('[CALC-BUS-U01] dobra', () => { expect(double(2)).toBe(4); });",
  ]),
  'tools/kit/.quality/tests/definitions.json': definitions({ 'src/calc.ts': 'CALC' }),
  'tools/kit/.quality/tests/baseline.json': baseline({
    'CALC-BUS-U01': { spec: 'src/calc.business.unit.spec.ts', assertions: 1 },
  }),
};
const WITH_KIT = manifest({ kit: { folders: {} } });

function app(root: string): TestPackage {
  return {
    name: 'app',
    dir: '',
    root,
    vitestConfig: 'vitest.config.mts',
    mutationConfig: 'vitest.config.mts',
  };
}

/** Sem mutação, todas as specs. */
const OFF: TestOptions = {
  mutation: 'off',
  changed: new Map([[ENV, 'all']]),
  compareBaseline: true,
  scope: 'all',
};

const PASSED: CaseResult = { spec: ENV_SPEC, title: 'dobra', status: 'passed', failure: '' };

function whole(file: string, score = 100): FileMutation {
  return { file, partial: false, score, mutants: 4, survived: 0, survivors: [] };
}

/** Dublês do Vitest e do Stryker que anotam com o que foram chamados; o Stryker dá o score de cada alvo. */
function fakes(
  results: readonly CaseResult[] = [PASSED],
  mutations: Readonly<Record<string, FileMutation>> = {},
) {
  const specRuns: (readonly [string, readonly string[] | undefined])[] = [];
  const mutationRuns: (readonly [string, readonly MutationTarget[]])[] = [];
  const tools = {
    runSpecs: (pkg: TestPackage, related?: readonly string[]) => {
      specRuns.push([pkg.name, related]);
      return [...results];
    },
    runMutation: (pkg: TestPackage, targets: readonly MutationTarget[]) => {
      mutationRuns.push([pkg.name, targets]);
      return Promise.resolve(targets.flatMap((target) => mutations[target.file] ?? []));
    },
  };
  return { tools, specRuns, mutationRuns };
}

describe('checkTests', () => {
  test('[GATE-BUS-U01] a clean package passes and reports its current cases', async () => {
    const root = fixture(APP);
    const { tools, specRuns, mutationRuns } = fakes();
    expect(await checkTests(root, manifest(), OFF, tools)).toStrictEqual([
      { pkg: app(root), problems: [], cases: CASES, mutations: [], failed: false },
    ]);
    expect(specRuns).toStrictEqual([['app', undefined]]);
    expect(mutationRuns).toStrictEqual([['app', []]]);
  });

  test('[GATE-BUS-U02] static problems, failures and the baseline come in order, and a failure skips the mutation', async () => {
    const root = fixture({
      ...APP,
      [ENV_SPEC]: spec('./env.js', 'double', [
        PASSING,
        "test('sem id', () => { expect(double(1)).toBe(2); });",
      ]),
      [`${CONFIG}/extra.ts`]: 'export const extra = 1;\n',
      [`${CONFIG}/other.business.unit.spec.ts`]:
        "import { expect, test } from 'vitest';\ntest('x', () => { expect(1).toBe(1); });\n",
      '.quality/tests/baseline.json': baseline({}),
    });
    const failed = { ...PASSED, status: 'failed', failure: 'AssertionError: x\n  at y' };
    const { tools, mutationRuns } = fakes([PASSED, failed]);
    const runs = await checkTests(root, manifest(), { ...OFF, mutation: 'all' }, tools);
    expect(
      runs.map((run) => run.problems.map((item) => `${item.code} ${item.location}`)),
    ).toStrictEqual([
      [
        `IMAGO-T001 ${CONFIG}/extra.ts`,
        `IMAGO-T003 ${CONFIG}/other.business.unit.spec.ts`,
        `IMAGO-T012 ${ENV_SPEC}:4`,
        `IMAGO-T014 ${ENV_SPEC}`,
        'IMAGO-T016 .quality/tests/baseline.json',
      ],
    ]);
    expect(runs[0]?.problems[3]?.message).toBe('O caso "dobra" falhou: AssertionError: x');
    expect(runs.map((run) => [run.cases, run.mutations, run.failed])).toStrictEqual([
      [CASES, [], true],
    ]);
    expect(mutationRuns).toStrictEqual([]);
  });

  test('[GATE-BUS-U03] without comparing, a stale baseline is no problem', async () => {
    const root = fixture({ ...APP, '.quality/tests/baseline.json': baseline({}) });
    const { tools } = fakes();
    const runs = await checkTests(root, manifest(), { ...OFF, compareBaseline: false }, tools);
    expect(runs.map((run) => run.problems)).toStrictEqual([[]]);
  });

  test('[GATE-BUS-U04] mutation all mutates the targets with a spec and checks the recorded score', async () => {
    const two = `${CONFIG}/two.ts`;
    const twoSpec = `${CONFIG}/two.business.unit.spec.ts`;
    const both = { ...CASES, 'TWO-BUS-U01': { spec: twoSpec, assertions: 1 } };
    const root = fixture({
      ...APP,
      [`${CONFIG}/en.ts`]: 'export const en = 1;\n',
      [two]: 'export const two = 2;\n',
      [twoSpec]: spec('./two.js', 'two', [
        "test('[TWO-BUS-U01] dois', () => { expect(two).toBe(2); });",
      ]),
      '.quality/tests/definitions.json': definitions({
        [ENV]: 'ENV',
        [`${CONFIG}/en.ts`]: 'EN',
        [two]: 'TWO',
      }),
      '.quality/tests/baseline.json': baseline(both, {
        [ENV]: { score: 60, mutants: 4, survived: 1 },
      }),
    });
    const dropped = { ...whole(ENV, 50), survived: 2, survivors: ['linha 2: X → y'] };
    const { tools, mutationRuns } = fakes([PASSED], { [ENV]: dropped, [two]: whole(two) });
    const runs = await checkTests(
      root,
      manifest(),
      { ...OFF, mutation: 'all', changed: new Map() },
      tools,
    );
    expect(mutationRuns).toStrictEqual([
      [
        'app',
        [
          { file: ENV, lines: 'all' },
          { file: two, lines: 'all' },
        ],
      ],
    ]);
    expect(runs).toStrictEqual([
      {
        pkg: app(root),
        problems: [
          {
            code: 'IMAGO-T002',
            location: `${CONFIG}/en.business.unit.spec.ts`,
            message: `Falta a spec business de ${CONFIG}/en.ts.`,
            hint: 'Crie-a com os casos [EN-BUS-U01]…',
          },
          {
            code: 'IMAGO-T018',
            location: ENV,
            message:
              'O score de mutação caiu de 60% para 50% (2 de 4 mutantes sobrevivem: linha 2: X → y).',
            hint: 'Escreva o caso que distingue o mutante do código real (ele precisa falhar no mutante).',
          },
        ],
        cases: both,
        mutations: [dropped, whole(two)],
        failed: false,
      },
    ]);
  });

  test('[GATE-BUS-U05] mutation changed mutates only the changed targets, each tool under its folder', async () => {
    const root = fixture({
      ...APP,
      ...KIT,
      'tools/kit/.quality/tests/baseline.json': baseline({}),
    });
    const { tools, mutationRuns } = fakes([], { 'src/calc.ts': whole('src/calc.ts', 70) });
    const options: TestOptions = {
      ...OFF,
      mutation: 'changed',
      changed: new Map([
        ['tools/kit/src/calc.ts', 'all'],
        ['src/calc.ts', 'all'],
      ]),
    };
    const runs = await checkTests(root, WITH_KIT, options, tools);
    expect(mutationRuns).toStrictEqual([
      ['app', []],
      ['kit', [{ file: 'src/calc.ts', lines: 'all' }]],
    ]);
    expect(
      runs.map((run) => [run.pkg.name, run.problems.map((item) => item.location)]),
    ).toStrictEqual([
      ['app', []],
      ['kit', ['tools/kit/.quality/tests/baseline.json', 'tools/kit/src/calc.ts']],
    ]);
  });

  test('[GATE-BUS-U06] mutation changed on the app mutates only the changed lines, by the path from the repository root', async () => {
    const root = fixture(APP);
    const { tools, mutationRuns } = fakes();
    await checkTests(
      root,
      manifest(),
      { ...OFF, mutation: 'changed', changed: new Map([[ENV, [[2, 2]]]]) },
      tools,
    );
    expect(mutationRuns).toStrictEqual([['app', [{ file: ENV, lines: [[2, 2]] }]]]);
  });

  test('[GATE-BUS-U07] with a scope, each package runs only the specs related to its changed code', async () => {
    const root = fixture({ ...APP, ...KIT });
    const { tools, specRuns } = fakes();
    const scope = new Set([ENV, 'tools/kit/src/calc.ts', 'tools/kit/README.md']);
    await checkTests(root, WITH_KIT, { ...OFF, scope }, tools);
    expect(specRuns).toStrictEqual([
      ['app', [ENV]],
      ['kit', ['src/calc.ts']],
    ]);
  });

  test('[GATE-BUS-U08] a package with nothing affected runs no spec and fails nothing', async () => {
    const root = fixture({ ...APP, ...KIT });
    const failed = { ...PASSED, status: 'failed' };
    const { tools, specRuns } = fakes([failed]);
    const runs = await checkTests(
      root,
      WITH_KIT,
      { ...OFF, scope: new Set(['tools/kit/src/calc.ts']) },
      tools,
    );
    expect(specRuns).toStrictEqual([['kit', ['src/calc.ts']]]);
    expect(runs.map((run) => [run.pkg.name, run.failed])).toStrictEqual([
      ['app', false],
      ['kit', true],
    ]);
  });

  test('[GATE-BUS-U09] e2e targets are not mutated; a target not yet defined is', async () => {
    const loose = `${CONFIG}/loose.ts`;
    const root = fixture({
      ...APP,
      [loose]: DOUBLE,
      [`${CONFIG}/loose.business.unit.spec.ts`]: spec('./loose.js', 'double', [PASSING]),
      '.quality/tests/definitions.json': definitions({ [ENV]: 'ENV' }, 'e2e'),
    });
    const { tools, mutationRuns } = fakes();
    await checkTests(root, manifest(), { ...OFF, mutation: 'all' }, tools);
    expect(mutationRuns).toStrictEqual([['app', [{ file: loose, lines: 'all' }]]]);
  });

  test('[GATE-BUS-U10] by default it drives the real Vitest and Stryker, which have nothing to run here', async () => {
    const root = fixture(APP);
    expect(await checkTests(root, manifest(), { ...OFF, scope: new Set() })).toStrictEqual([
      { pkg: app(root), problems: [], cases: CASES, mutations: [], failed: false },
    ]);
  });

  test('[GATE-BUS-U11] a target is tested by the specs named after its whole name', async () => {
    const parse = `${CONFIG}/parse.tsv.ts`;
    const root = fixture({
      ...APP,
      [parse]: DOUBLE,
      [`${CONFIG}/parse.tsv.business.unit.spec.ts`]: spec('./parse.tsv.js', 'double', [
        "test('[PARSE-BUS-U01] dobra', () => { expect(double(2)).toBe(4); });",
      ]),
      '.quality/tests/definitions.json': definitions({ [ENV]: 'ENV', [parse]: 'PARSE' }),
    });
    const { tools, mutationRuns } = fakes();
    await checkTests(root, manifest(), { ...OFF, mutation: 'all' }, tools);
    expect(mutationRuns).toStrictEqual([
      [
        'app',
        [
          { file: ENV, lines: 'all' },
          { file: parse, lines: 'all' },
        ],
      ],
    ]);
  });
});
