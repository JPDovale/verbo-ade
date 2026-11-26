import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { runMutation } from './mutation.js';
import type { TestPackage } from './packages.js';
import type { FileMutation } from './scores.js';

/** Dentro de tools/quality: o Vitest do pacote é achado subindo as pastas. */
const FIXTURES = join(import.meta.dirname, '..', '..', '.quality');
const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O config dos testes não importa à mutação: só o da mutação (`mutationConfig`). */
function fixture(
  files: Readonly<Record<string, string>>,
  mutationConfig?: string,
  dir = 'tools/fixture',
): TestPackage {
  mkdirSync(FIXTURES, { recursive: true });
  const root = mkdtempSync(join(FIXTURES, 'fixture-'));
  dirs.push(root);
  Object.entries({ 'package.json': '{ "type": "module" }\n', ...files }).forEach(([file, code]) => {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), code);
  });
  return { name: 'fixture', dir, root, vitestConfig: 'missing.config.mts', mutationConfig };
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

const WHOLE = 'all' as const;

/** As pastas que não vão para o sandbox: uma spec que falha nelas não pode rodar. */
const OUTSIDE = ['out', 'dist', 'tools', '.quality', 'resources', 'build'];
const CHECKS = ['checks/**/*.check.ts', ...OUTSIDE.map((dir) => `${dir}/*.check.ts`)];
/** Importa o alvo: o Stryker só roda as specs ligadas ao arquivo mutado. */
const FAILING = [
  "import { test } from 'vitest';",
  "import { sum } from '../src/calc.js';",
  "test('fora', () => { throw new Error(String(sum(1, 1))); });",
  '',
].join('\n');

/** A spec de um módulo que exporta `WORD`, com uma única asserção. */
function wordSpec(name: string, assertion: string): string {
  return `import { expect, test } from 'vitest';\nimport { WORD } from './${name}.js';\ntest('${name}', () => { ${assertion} });\n`;
}

describe('runMutation', () => {
  test('[MUTATI-BUS-E01] no files means no mutation', async () => {
    expect(await runMutation(fixture({}), [])).toStrictEqual([]);
  });

  test('[MUTATI-BUS-E02] scores each file from its killed and surviving mutants', async () => {
    const cwd = process.cwd();
    const exitCode = process.exitCode;
    const pkg = fixture({
      'src/calc.ts': CALC,
      'src/calc.spec.ts': calcSpec('./calc.js'),
      'src/plain.ts': 'export const plain = 1;\n',
      'tsconfig.json': '{ "extends": "./.quality/base.json" }\n',
      '.quality/base.json': '{}\n',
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

  test('[MUTATI-BUS-E03] with a mutation config, Stryker runs the specs it chooses (not the test config)', async () => {
    const pkg = fixture(
      {
        'vitest.mutation.config.mts': `export default { test: { include: ${JSON.stringify(CHECKS)}, exclude: ['**/node_modules/**'] } };\n`,
        'src/calc.ts': CALC,
        'checks/calc.check.ts': calcSpec('../src/calc.js'),
        ...Object.fromEntries(OUTSIDE.map((dir) => [`${dir}/x.check.ts`, FAILING])),
      },
      'vitest.mutation.config.mts',
    );
    expect(await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }])).toStrictEqual([
      CALC_RESULT,
    ]);
  }, 120_000);

  test('[MUTATI-BUS-E04] the app takes its tsconfig to the sandbox', async () => {
    const pkg = fixture(
      {
        'src/calc.ts': CALC,
        'src/calc.spec.ts': calcSpec('./calc.js'),
        'tsconfig.json': '{ "extends": "../../base.json" }\n',
        '.quality/base.json': '{}\n',
      },
      undefined,
      '',
    );
    expect(await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }])).toStrictEqual([
      CALC_RESULT,
    ]);
  }, 120_000);

  test('[MUTATI-BUS-E05] with line ranges, only the mutants inside them run and the result is partial', async () => {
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

  test('[MUTATI-BUS-E06] each run leaves the incremental report for the next one', async () => {
    const pkg = fixture({ 'src/calc.ts': CALC, 'src/calc.spec.ts': calcSpec('./calc.js') });
    await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }]);
    expect(existsSync(join(pkg.root, '.quality/mutation-cache/incremental.json'))).toBe(true);
    expect(await runMutation(pkg, [{ file: 'src/calc.ts', lines: WHOLE }])).toStrictEqual([
      CALC_RESULT,
    ]);
  }, 120_000);

  test('[MUTATI-BUS-E07] a spec rewritten under the same case name runs again instead of coming from the cache', async () => {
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
    expect(existsSync(join(pkg.root, '.quality/mutation-cache/specs.sha256'))).toBe(true);
  }, 120_000);

  test('[MUTATI-BUS-E08] a spec changed before a run on another file still reruns its own target later', async () => {
    const pkg = fixture({
      'src/one.ts': "export const WORD = 'um';\n",
      'src/one.spec.ts': wordSpec('one', "expect(WORD).toBe('um');"),
      'src/two.ts': "export const WORD = 'dois';\n",
      'src/two.spec.ts': wordSpec('two', "expect(typeof WORD).toBe('string');"),
    });
    const two = [{ file: 'src/two.ts', lines: WHOLE }];
    const before = await runMutation(pkg, two);
    writeFileSync(join(pkg.root, 'src/two.spec.ts'), wordSpec('two', "expect(WORD).toBe('dois');"));
    await runMutation(pkg, [{ file: 'src/one.ts', lines: WHOLE }]);
    const after = await runMutation(pkg, two);
    expect(before.map((result) => result.score)).toStrictEqual([0]);
    expect(after.map((result) => result.score)).toStrictEqual([100]);
  }, 180_000);
});
