import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { checkTests, type TestOptions } from './gate.js';
import type { TestPackage } from './packages.js';
import type { CaseResult } from './results.js';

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

function definitions(codes: Readonly<Record<string, string>>): string {
  const targets = Object.fromEntries(
    Object.entries(codes).map(([file, code]) => [
      file,
      { code, categories: { business: true, validation: false, contract: false }, level: 'unit' },
    ]),
  );
  return JSON.stringify({ version: 1, targets });
}

function baseline(cases: Readonly<Record<string, { spec: string; assertions: number }>>): string {
  return JSON.stringify({ version: 1, cases });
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
  return { name: 'app', dir: '', root, vitestConfig: 'vitest.config.mts' };
}

/** Todas as specs, comparando a baseline. */
const ALL: TestOptions = { compareBaseline: true, scope: 'all' };

const PASSED: CaseResult = { spec: ENV_SPEC, title: 'dobra', status: 'passed', failure: '' };

/** Um dublê do Vitest que anota com o que foi chamado. */
function fakes(results: readonly CaseResult[] = [PASSED]) {
  const specRuns: (readonly [string, readonly string[] | undefined])[] = [];
  const tools = {
    runSpecs: (pkg: TestPackage, related?: readonly string[]) => {
      specRuns.push([pkg.name, related]);
      return [...results];
    },
  };
  return { tools, specRuns };
}

describe('checkTests', () => {
  test('[GATE-BUS-U01] a clean package passes and reports its current cases', () => {
    const root = fixture(APP);
    const { tools, specRuns } = fakes();
    expect(checkTests(root, manifest(), ALL, tools)).toStrictEqual([
      { pkg: app(root), problems: [], cases: CASES, failed: false },
    ]);
    expect(specRuns).toStrictEqual([['app', undefined]]);
  });

  test('[GATE-BUS-U02] static problems, failures and the baseline come in order', () => {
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
    const { tools } = fakes([PASSED, failed]);
    const runs = checkTests(root, manifest(), ALL, tools);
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
    expect(runs.map((run) => [run.cases, run.failed])).toStrictEqual([[CASES, true]]);
  });

  test('[GATE-BUS-U03] without comparing, a stale baseline is no problem', () => {
    const root = fixture({ ...APP, '.quality/tests/baseline.json': baseline({}) });
    const { tools } = fakes();
    const runs = checkTests(root, manifest(), { ...ALL, compareBaseline: false }, tools);
    expect(runs.map((run) => run.problems)).toStrictEqual([[]]);
  });

  test('[GATE-BUS-U04] a target without its spec fails T002, and the cases of every spec are reported', () => {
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
      '.quality/tests/baseline.json': baseline(both),
    });
    const { tools } = fakes();
    expect(checkTests(root, manifest(), ALL, tools)).toStrictEqual([
      {
        pkg: app(root),
        problems: [
          {
            code: 'IMAGO-T002',
            location: `${CONFIG}/en.business.unit.spec.ts`,
            message: `Falta a spec business de ${CONFIG}/en.ts.`,
            hint: 'Crie-a com os casos [EN-BUS-U01]…',
          },
        ],
        cases: both,
        failed: false,
      },
    ]);
  });

  test('[GATE-BUS-U07] with a scope, each package runs only the specs related to its changed code', () => {
    const root = fixture({ ...APP, ...KIT });
    const { tools, specRuns } = fakes();
    const scope = new Set([ENV, 'tools/kit/src/calc.ts', 'tools/kit/README.md']);
    checkTests(root, WITH_KIT, { ...ALL, scope }, tools);
    expect(specRuns).toStrictEqual([
      ['app', [ENV]],
      ['kit', ['src/calc.ts']],
    ]);
  });

  test('[GATE-BUS-U08] a package with nothing affected runs no spec and fails nothing', () => {
    const root = fixture({ ...APP, ...KIT });
    const failed = { ...PASSED, status: 'failed' };
    const { tools, specRuns } = fakes([failed]);
    const runs = checkTests(
      root,
      WITH_KIT,
      { ...ALL, scope: new Set(['tools/kit/src/calc.ts']) },
      tools,
    );
    expect(specRuns).toStrictEqual([['kit', ['src/calc.ts']]]);
    expect(runs.map((run) => [run.pkg.name, run.failed])).toStrictEqual([
      ['app', false],
      ['kit', true],
    ]);
  });

  test('[GATE-BUS-U10] by default it drives the real Vitest, which has nothing to run here', () => {
    const root = fixture(APP);
    expect(checkTests(root, manifest(), { ...ALL, scope: new Set() })).toStrictEqual([
      { pkg: app(root), problems: [], cases: CASES, failed: false },
    ]);
  });

  test('[GATE-BUS-U11] a target is tested by the specs named after its whole name', () => {
    const parse = `${CONFIG}/parse.tsv.ts`;
    const root = fixture({
      ...APP,
      [parse]: DOUBLE,
      [`${CONFIG}/parse.tsv.business.unit.spec.ts`]: spec('./parse.tsv.js', 'double', [
        "test('[PARSE-BUS-U01] dobra', () => { expect(double(2)).toBe(4); });",
      ]),
      '.quality/tests/definitions.json': definitions({ [ENV]: 'ENV', [parse]: 'PARSE' }),
    });
    const { tools } = fakes();
    const runs = checkTests(root, manifest(), { ...ALL, compareBaseline: false }, tools);
    expect(runs.map((run) => run.problems)).toStrictEqual([[]]);
  });
});
