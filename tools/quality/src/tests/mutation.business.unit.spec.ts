import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { mutationProblems, runMutation, type FileMutation } from './mutation.js';
import type { TestPackage } from './packages.js';

/** Dentro de tools/quality: o Vitest do pacote é achado subindo as pastas. */
const FIXTURES = join(import.meta.dirname, '..', '..', '.imago');
const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function fixture(
  files: Readonly<Record<string, string>>,
  vitestConfig?: string,
  dir = 'tools/fixture',
): TestPackage {
  mkdirSync(FIXTURES, { recursive: true });
  const root = mkdtempSync(join(FIXTURES, 'fixture-'));
  dirs.push(root);
  Object.entries({ 'package.json': '{ "type": "module" }\n', ...files }).forEach(([file, code]) => {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), code);
  });
  return { name: 'fixture', dir, root, vitestConfig };
}

const CALC = [
  'export function sum(a: number, b: number): number {',
  '  return a + b;',
  '}',
  'export function sign(n: number): string {',
  "  return n > 0 ? 'pos' : 'neg';",
  '}',
  'export function unused(): string {',
  "  return 'nunca';",
  '}',
  'export function fallback(value: object | undefined): object {',
  '  return value ?? { first: 1, second: 2, third: 3, fourth: 4 };',
  '}',
  '',
].join('\n');

function calcSpec(from: string): string {
  return [
    "import { expect, test } from 'vitest';",
    `import { sign, sum } from '${from}';`,
    "test('sum', () => { expect(sum(1, 2)).toBe(3); });",
    "test('sign', () => { expect(sign(1)).toBe('pos'); expect(sign(-1)).toBe('neg'); });",
    '',
  ].join('\n');
}

const CALC_RESULT: FileMutation = {
  file: 'src/calc.ts',
  partial: false,
  score: 57.1,
  mutants: 14,
  survived: 6,
  survivors: [
    'linha 5: EqualityOperator → n >= 0',
    'linha 7: BlockStatement → {}',
    'linha 8: StringLiteral → ""',
    'linha 10: BlockStatement → {}',
    'linha 11: LogicalOperator → value && { first: 1, second: 2, third: 3, fourth: ',
    'linha 11: ObjectLiteral → {}',
  ],
};

function mutation(
  file: string,
  score: number,
  survivors: readonly string[] = [],
  partial = false,
): FileMutation {
  return { file, partial, score, mutants: 10, survived: survivors.length, survivors };
}

const WHOLE = 'all' as const;

/** As pastas que não vão para o sandbox: uma spec que falha nelas não pode rodar. */
const OUTSIDE = ['out', 'dist', 'tools', '.imago', 'resources', 'build'];
const CHECKS = ['checks/**/*.check.ts', ...OUTSIDE.map((dir) => `${dir}/*.check.ts`)];
/** Importa o alvo: o Stryker só roda as specs ligadas ao arquivo mutado. */
const FAILING = [
  "import { test } from 'vitest';",
  "import { sum } from '../src/calc.js';",
  "test('fora', () => { throw new Error(String(sum(1, 1))); });",
  '',
].join('\n');

const HINT =
  'Escreva o caso que distingue o mutante do código real (ele precisa falhar no mutante).';

describe('runMutation', () => {
  test('[MUTATI-BUS-U01] no files means no mutation', async () => {
    expect(await runMutation(fixture({}), [])).toStrictEqual([]);
  });

  test('[MUTATI-BUS-U02] scores each file from its killed and surviving mutants', async () => {
    const cwd = process.cwd();
    const exitCode = process.exitCode;
    const pkg = fixture({
      'src/calc.ts': CALC,
      'src/calc.spec.ts': calcSpec('./calc.js'),
      'src/plain.ts': 'export const plain = 1;\n',
      'tsconfig.json': '{ "extends": "./.imago/base.json" }\n',
      '.imago/base.json': '{}\n',
    });
    expect(
      await runMutation(pkg, [
        { file: 'src/calc.ts', lines: WHOLE },
        { file: 'src/plain.ts', lines: WHOLE },
      ]),
    ).toStrictEqual([
      CALC_RESULT,
      { file: 'src/plain.ts', partial: false, score: 100, mutants: 0, survived: 0, survivors: [] },
    ]);
    expect(process.cwd()).toBe(cwd);
    expect(process.exitCode).toBe(exitCode);
  }, 120_000);

  test('[MUTATI-BUS-U03] with a Vitest config, Stryker runs the specs the config chooses', async () => {
    const pkg = fixture(
      {
        'vitest.config.mts': `export default { test: { include: ${JSON.stringify(CHECKS)}, exclude: ['**/node_modules/**'] } };\n`,
        'src/calc.ts': CALC,
        'checks/calc.check.ts': calcSpec('../src/calc.js'),
        ...Object.fromEntries(OUTSIDE.map((dir) => [`${dir}/x.check.ts`, FAILING])),
      },
      'vitest.config.mts',
    );
    expect(await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }])).toStrictEqual([
      CALC_RESULT,
    ]);
  }, 120_000);

  test('[MUTATI-BUS-U04] the app takes its tsconfig to the sandbox', async () => {
    const pkg = fixture(
      {
        'src/calc.ts': CALC,
        'src/calc.spec.ts': calcSpec('./calc.js'),
        'tsconfig.json': '{ "extends": "../../base.json" }\n',
        '.imago/base.json': '{}\n',
      },
      undefined,
      '',
    );
    expect(await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }])).toStrictEqual([
      CALC_RESULT,
    ]);
  }, 120_000);

  test('[MUTATI-BUS-U09] with line ranges, only the mutants inside them run and the result is partial', async () => {
    const pkg = fixture({ 'src/calc.ts': CALC, 'src/calc.spec.ts': calcSpec('./calc.js') });
    expect(
      await runMutation(pkg, [
        {
          file: 'src/calc.ts',
          lines: [
            [2, 2],
            [8, 8],
          ],
        },
      ]),
    ).toStrictEqual([
      {
        file: 'src/calc.ts',
        partial: true,
        score: 50,
        mutants: 2,
        survived: 1,
        survivors: ['linha 8: StringLiteral → ""'],
      },
    ]);
  }, 120_000);

  test('[MUTATI-BUS-U10] each run leaves the incremental report for the next one', async () => {
    const pkg = fixture({ 'src/calc.ts': CALC, 'src/calc.spec.ts': calcSpec('./calc.js') });
    await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }]);
    expect(existsSync(join(pkg.root, '.imago/mutation-cache/incremental.json'))).toBe(true);
    expect(await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }])).toStrictEqual([
      CALC_RESULT,
    ]);
  }, 120_000);

  test('[MUTATI-BUS-U13] a spec rewritten under the same case name runs again instead of coming from the cache', async () => {
    const one = "export const WORD = 'um';\n";
    const weak =
      "import { expect, test } from 'vitest';\nimport { WORD } from './one.js';\ntest('one', () => { expect(typeof WORD).toBe('string'); });\n";
    const strong =
      "import { expect, test } from 'vitest';\nimport { WORD } from './one.js';\ntest('one', () => { expect(WORD).toBe('um'); });\n";
    const pkg = fixture({ 'src/one.ts': one, 'src/one.spec.ts': weak });
    const target = [{ file: 'src/one.ts', lines: WHOLE }];
    const before = await runMutation(pkg, target);
    writeFileSync(join(pkg.root, 'src/one.spec.ts'), strong);
    const after = await runMutation(pkg, target);
    expect(before.map((result) => result.score)).toStrictEqual([0]);
    expect(after.map((result) => result.score)).toStrictEqual([100]);
    expect(existsSync(join(pkg.root, '.imago/mutation-cache/specs.sha256'))).toBe(true);
  }, 120_000);
});

describe('mutationProblems', () => {
  test('[MUTATI-BUS-U05] a new target below 80 is a T017 listing up to five survivors', () => {
    const survivors = ['s1', 's2', 's3', 's4', 's5', 's6'];
    expect(mutationProblems('tools/q/', [mutation('src/a.ts', 79.9, survivors)], {})).toStrictEqual(
      [
        {
          code: 'IMAGO-T017',
          location: 'tools/q/src/a.ts',
          message:
            'Score de mutação 79.9% abaixo de 80% (6 de 10 mutantes sobrevivem: s1; s2; s3; s4; s5).',
          hint: HINT,
        },
      ],
    );
  });

  test('[MUTATI-BUS-U06] a new target at 80 or more has no problem', () => {
    expect(
      mutationProblems('', [mutation('src/a.ts', 80), mutation('src/b.ts', 100)], {}),
    ).toStrictEqual([]);
  });

  test('[MUTATI-BUS-U07] a recorded score that dropped is a T018, even above 80', () => {
    const recorded = { 'src/a.ts': { score: 95, mutants: 10, survived: 0 } };
    expect(
      mutationProblems('', [mutation('src/a.ts', 90, ['linha 1: X → y'])], recorded),
    ).toStrictEqual([
      {
        code: 'IMAGO-T018',
        location: 'src/a.ts',
        message:
          'O score de mutação caiu de 95% para 90% (1 de 10 mutantes sobrevivem: linha 1: X → y).',
        hint: HINT,
      },
    ]);
  });

  test('[MUTATI-BUS-U08] a recorded score kept or raised has no problem, even below 80', () => {
    const recorded = {
      'src/a.ts': { score: 50, mutants: 10, survived: 5 },
      'src/b.ts': { score: 40, mutants: 10, survived: 6 },
    };
    expect(
      mutationProblems('', [mutation('src/a.ts', 50), mutation('src/b.ts', 60)], recorded),
    ).toStrictEqual([]);
  });

  test('[MUTATI-BUS-U11] the changed lines below 80 are a T017, whatever was recorded', () => {
    const recorded = { 'src/a.ts': { score: 60, mutants: 10, survived: 4 } };
    expect(
      mutationProblems('', [mutation('src/a.ts', 70, ['linha 3: X → y'], true)], recorded),
    ).toStrictEqual([
      {
        code: 'IMAGO-T017',
        location: 'src/a.ts',
        message:
          'Score de mutação 70% nas linhas alteradas, abaixo de 80% (1 de 10 mutantes sobrevivem: linha 3: X → y).',
        hint: HINT,
      },
    ]);
  });

  test('[MUTATI-BUS-U12] the changed lines at 80 or more pass, even under a higher recorded score', () => {
    const recorded = { 'src/a.ts': { score: 100, mutants: 10, survived: 0 } };
    expect(
      mutationProblems('', [mutation('src/a.ts', 80, ['linha 3: X → y'], true)], recorded),
    ).toStrictEqual([]);
  });
});
