import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { TestPackage } from './packages.js';
import type { CaseResult } from './results.js';
import { runSpecs } from './runner.js';

/** Dentro de tools/quality: o Vitest do pacote é achado subindo as pastas. */
const FIXTURES = join(import.meta.dirname, '..', '..', '.quality');
const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function fixture(files: Readonly<Record<string, string>>, vitestConfig?: string): TestPackage {
  mkdirSync(FIXTURES, { recursive: true });
  const root = mkdtempSync(join(FIXTURES, 'fixture-'));
  dirs.push(root);
  Object.entries({ 'package.json': '{ "type": "module" }\n', ...files }).forEach(([file, code]) => {
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), code);
  });
  return { name: 'fixture', dir: 'tools/fixture', root, vitestConfig, mutationConfig: undefined };
}

const SPEC = [
  "import { expect, test } from 'vitest';",
  "import { one } from './one.js';",
  "test('passa', () => { expect(one()).toBe(1); });",
  "test('falha', () => { expect(one()).toBe(2); });",
  "test.skip('pulado', () => { expect(one()).toBe(1); });",
].join('\n');

/** O caso sem a mensagem inteira da falha (que traz a pilha): só a primeira linha. */
function brief(results: readonly CaseResult[]): CaseResult[] {
  return results.map((item) => ({ ...item, failure: item.failure.split('\n')[0] ?? '' }));
}

describe('runSpecs', () => {
  test('[RUNNER-BUS-E01] runs the specs of src and returns every case with its result', () => {
    const pkg = fixture({
      'src/one.ts': 'export function one() { return 1; }\n',
      'src/x/one.spec.ts': SPEC.replace('./one.js', '../one.js'),
      'other/one.spec.ts': "import { test } from 'vitest';\ntest('fora', () => {});\n",
    });
    expect(brief(runSpecs(pkg))).toStrictEqual([
      { spec: 'src/x/one.spec.ts', title: 'passa', status: 'passed', failure: '' },
      {
        spec: 'src/x/one.spec.ts',
        title: 'falha',
        status: 'failed',
        failure: 'AssertionError: expected 1 to be 2 // Object.is equality',
      },
      { spec: 'src/x/one.spec.ts', title: 'pulado', status: 'skipped', failure: '' },
    ]);
  }, 60_000);

  test('[RUNNER-BUS-E02] a spec that does not load is one failed case for the file', () => {
    const pkg = fixture({
      'src/broken.spec.ts': "import { test } from 'vitest';\nthrow new Error('quebrou');\n",
    });
    expect(brief(runSpecs(pkg))).toStrictEqual([
      { spec: 'src/broken.spec.ts', title: '(arquivo)', status: 'failed', failure: 'quebrou' },
    ]);
  }, 60_000);

  test('[RUNNER-BUS-E03] with a Vitest config, the config chooses the specs', () => {
    const pkg = fixture(
      {
        'vitest.config.mts': "export default { test: { include: ['checks/**/*.check.ts'] } };\n",
        'checks/one.check.ts':
          "import { expect, test } from 'vitest';\ntest('ok', () => { expect(1).toBe(1); });\n",
        'src/one.spec.ts': "import { test } from 'vitest';\ntest('fora', () => {});\n",
      },
      'vitest.config.mts',
    );
    expect(runSpecs(pkg)).toStrictEqual([
      { spec: 'checks/one.check.ts', title: 'ok', status: 'passed', failure: '' },
    ]);
  }, 60_000);

  test('[RUNNER-BUS-E04] a package without specs has no cases', () => {
    const pkg = fixture({ 'src/one.ts': 'export const one = 1;\n' });
    expect(runSpecs(pkg)).toStrictEqual([]);
  }, 60_000);

  test('[RUNNER-BUS-E05] a Vitest that does not run is an error naming the package', () => {
    const pkg = fixture({}, 'missing.config.mts');
    expect(() => runSpecs(pkg)).toThrow(
      'O Vitest não rodou em fixture: ENOENT: no such file or directory',
    );
  }, 60_000);

  test('[RUNNER-BUS-E06] every failure of a case is kept, one after the other', () => {
    const pkg = fixture({
      'src/soft.spec.ts': [
        "import { expect, test } from 'vitest';",
        "test('duas', () => { expect.soft(1 + 0).toBe(2); expect.soft(1 + 0).toBe(3); });",
      ].join('\n'),
    });
    const [result] = runSpecs(pkg);
    expect(
      result?.failure.split('\n').filter((line) => line.startsWith('AssertionError')),
    ).toStrictEqual([
      'AssertionError: expected 1 to be 2 // Object.is equality',
      'AssertionError: expected 1 to be 3 // Object.is equality',
    ]);
  }, 60_000);

  test('[RUNNER-BUS-E07] the specs run in the environment given, by default the one without hook variables', () => {
    const pkg = fixture({
      'src/env.spec.ts': [
        "import { expect, test } from 'vitest';",
        "test('dado', () => { expect(process.env['IMAGO_PROBE']).toBe('sim'); });",
      ].join('\n'),
    });
    expect(brief(runSpecs(pkg, undefined, { ...process.env, IMAGO_PROBE: 'sim' }))).toStrictEqual([
      { spec: 'src/env.spec.ts', title: 'dado', status: 'passed', failure: '' },
    ]);
    expect(brief(runSpecs(pkg))).toStrictEqual([
      {
        spec: 'src/env.spec.ts',
        title: 'dado',
        status: 'failed',
        failure: "AssertionError: expected undefined to be 'sim' // Object.is equality",
      },
    ]);
  }, 60_000);

  test('[RUNNER-BUS-E08] with related files, only the specs that import them run', () => {
    const pkg = fixture({
      'src/one.ts': 'export function one() { return 1; }\n',
      'src/two.ts': 'export const two = 2;\n',
      'src/one.spec.ts':
        "import { expect, test } from 'vitest';\nimport { one } from './one.js';\ntest('um', () => { expect(one()).toBe(1); });\n",
      'src/two.spec.ts':
        "import { expect, test } from 'vitest';\nimport { two } from './two.js';\ntest('dois', () => { expect(two).toBe(2); });\n",
    });
    expect(runSpecs(pkg, ['src/two.ts'])).toStrictEqual([
      { spec: 'src/two.spec.ts', title: 'dois', status: 'passed', failure: '' },
    ]);
    expect(runSpecs(pkg, ['src/none.ts'])).toStrictEqual([]);
  }, 60_000);
});
