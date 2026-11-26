import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { checkTests, type TestOptions } from './gate.js';

/** Dentro de tools/quality: o Vitest e o Stryker do pacote são achados subindo as pastas. */
const FIXTURES = join(import.meta.dirname, '..', '..', '.imago');
const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function fixture(files: Readonly<Record<string, string>>): string {
  mkdirSync(FIXTURES, { recursive: true });
  const root = mkdtempSync(join(FIXTURES, 'fixture-'));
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
      packages: { shared: [], main: [], preload: [], renderer: [] },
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

function baseline(
  cases: Readonly<Record<string, { spec: string; assertions: number }>>,
  mutation: Readonly<Record<string, { score: number; mutants: number; survived: number }>> = {},
): string {
  return JSON.stringify({ version: 1, cases, mutation });
}

function spec(from: string, cases: readonly string[]): string {
  return [
    "import { expect, test } from 'vitest';",
    `import { double } from '${from}';`,
    ...cases,
  ].join('\n');
}

const DOUBLE = 'export function double(n: number): number {\n  return n * 2;\n}\n';
const HALF = 'export function half(n: number): number {\n  return n / 2;\n}\n';
const PASSING = "test('[ENV-BUS-U01] dobra', () => { expect(double(2)).toBe(4); });";
const CASES = { 'ENV-BUS-U01': { spec: ENV_SPEC, assertions: 1 } };

/** O app limpo: um config com a sua spec, definição e baseline. */
const APP = {
  'vitest.config.mts': "export default { test: { include: ['src/**/*.spec.ts'] } };\n",
  [ENV]: DOUBLE,
  [ENV_SPEC]: spec('./env.js', [PASSING]),
  '.imago/tests/definitions.json': definitions({ [ENV]: 'ENV' }),
  '.imago/tests/baseline.json': baseline(CASES),
};

function app(root: string) {
  return { name: 'app', dir: '', root, vitestConfig: 'vitest.config.mts' };
}

/** Sem mutação, nem para os arquivos alterados. */
const OFF: TestOptions = {
  mutation: 'off',
  changed: new Map([[ENV, 'all']]),
  compareBaseline: true,
};

describe('checkTests', () => {
  test('[GATE-BUS-U01] a clean package passes and reports its current cases', async () => {
    const root = fixture(APP);
    expect(await checkTests(root, manifest(), OFF)).toStrictEqual([
      { pkg: app(root), problems: [], cases: CASES, mutations: [], failed: false },
    ]);
  }, 120_000);

  test('[GATE-BUS-U02] static problems, failures and the baseline come in order, without mutation', async () => {
    const root = fixture({
      ...APP,
      [ENV_SPEC]: spec('./env.js', [
        "test('[ENV-BUS-U01] dobra', () => { expect(double(2)).toBe(5); });",
        "test('sem id', () => { expect(double(1)).toBe(2); });",
      ]),
      [`${CONFIG}/extra.ts`]: 'export const extra = 1;\n',
      [`${CONFIG}/other.business.unit.spec.ts`]:
        "import { expect, test } from 'vitest';\ntest('x', () => { expect(1).toBe(1); });\n",
      '.imago/tests/baseline.json': baseline({}),
    });
    const runs = await checkTests(root, manifest(), { ...OFF, mutation: 'all' });
    expect(
      runs.map((run) => run.problems.map((item) => `${item.code} ${item.location}`)),
    ).toStrictEqual([
      [
        `IMAGO-T001 ${CONFIG}/extra.ts`,
        `IMAGO-T003 ${CONFIG}/other.business.unit.spec.ts`,
        `IMAGO-T012 ${ENV_SPEC}:4`,
        `IMAGO-T014 ${ENV_SPEC}`,
        'IMAGO-T016 .imago/tests/baseline.json',
      ],
    ]);
    expect(runs[0]?.problems[3]?.message).toBe(
      'O caso "[ENV-BUS-U01] dobra" falhou: AssertionError: expected 4 to be 5 // Object.is equality',
    );
    expect(runs.map((run) => [run.cases, run.mutations, run.failed])).toStrictEqual([
      [CASES, [], true],
    ]);
  }, 120_000);

  test('[GATE-BUS-U03] without comparing, a stale baseline is no problem', async () => {
    const root = fixture({ ...APP, '.imago/tests/baseline.json': baseline({}) });
    const runs = await checkTests(root, manifest(), { ...OFF, compareBaseline: false });
    expect(runs.map((run) => run.problems)).toStrictEqual([[]]);
  }, 120_000);

  /** Duas specs no pacote: cada alvo é mutado pela sua. */
  const TWO_SPEC = `${CONFIG}/two.business.unit.spec.ts`;
  const BOTH = { ...CASES, 'TWO-BUS-U01': { spec: TWO_SPEC, assertions: 1 } };

  test('[GATE-BUS-U04] mutation all mutates the targets with a spec and checks the recorded score', async () => {
    const root = fixture({
      ...APP,
      [ENV]: `${DOUBLE}${HALF}`,
      [`${CONFIG}/en.ts`]: 'export const en = 1;\n',
      [`${CONFIG}/two.ts`]: 'export const two = 2;\n',
      [TWO_SPEC]: [
        "import { expect, test } from 'vitest';",
        "import { two } from './two.js';",
        "test('[TWO-BUS-U01] dois', () => { expect(two).toBe(2); });",
      ].join('\n'),
      '.imago/tests/definitions.json': definitions({
        [ENV]: 'ENV',
        [`${CONFIG}/en.ts`]: 'EN',
        [`${CONFIG}/two.ts`]: 'TWO',
      }),
      '.imago/tests/baseline.json': baseline(BOTH, {
        [ENV]: { score: 60, mutants: 4, survived: 1 },
      }),
    });
    const runs = await checkTests(root, manifest(), {
      ...OFF,
      mutation: 'all',
      changed: new Map(),
    });
    const survivors = ['linha 4: BlockStatement → {}', 'linha 5: ArithmeticOperator → n * 2'];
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
            message: `O score de mutação caiu de 60% para 50% (2 de 4 mutantes sobrevivem: ${survivors.join('; ')}).`,
            hint: 'Escreva o caso que distingue o mutante do código real (ele precisa falhar no mutante).',
          },
        ],
        cases: BOTH,
        mutations: [
          { file: ENV, partial: false, score: 50, mutants: 4, survived: 2, survivors },
          {
            file: `${CONFIG}/two.ts`,
            partial: false,
            score: 100,
            mutants: 0,
            survived: 0,
            survivors: [],
          },
        ],
        failed: false,
      },
    ]);
  }, 120_000);

  test('[GATE-BUS-U05] mutation changed mutates only the changed targets, each tool under its folder', async () => {
    const root = fixture({
      ...APP,
      'tools/kit/src/calc.ts': DOUBLE,
      'tools/kit/src/calc.business.unit.spec.ts': spec('./calc.js', [
        "test('[CALC-BUS-U01] dobra', () => { expect(double(2)).toBe(4); });",
      ]),
      'tools/kit/.imago/tests/definitions.json': definitions({ 'src/calc.ts': 'CALC' }),
    });
    const options: TestOptions = {
      mutation: 'changed',
      changed: new Map([
        ['tools/kit/src/calc.ts', 'all'],
        ['src/calc.ts', 'all'],
      ]),
      compareBaseline: true,
    };
    const runs = await checkTests(root, manifest({ kit: { folders: {} } }), options);
    expect(
      runs.map((run) => [run.pkg.name, run.problems.map((item) => item.location), run.mutations]),
    ).toStrictEqual([
      ['app', [], []],
      [
        'kit',
        ['tools/kit/.imago/tests/baseline.json'],
        [
          {
            file: 'src/calc.ts',
            partial: false,
            score: 100,
            mutants: 2,
            survived: 0,
            survivors: [],
          },
        ],
      ],
    ]);
  }, 120_000);

  test('[GATE-BUS-U06] mutation changed on the app mutates only the changed lines, by the path from the repository root', async () => {
    const root = fixture(APP);
    const options: TestOptions = {
      mutation: 'changed',
      changed: new Map([[ENV, [[2, 2]]]]),
      compareBaseline: true,
    };
    const runs = await checkTests(root, manifest(), options);
    expect(runs.map((run) => run.mutations)).toStrictEqual([
      [{ file: ENV, partial: true, score: 100, mutants: 1, survived: 0, survivors: [] }],
    ]);
  }, 120_000);
});
