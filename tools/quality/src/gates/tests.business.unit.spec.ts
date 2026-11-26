import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { checkTestsGate } from './tests.js';

const VITEST = dirname(createRequire(import.meta.url).resolve('vitest/package.json'));
const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um repositório em `<temp>/repo`, com o Vitest instalado em `<temp>/node_modules`. */
function repository(files: Readonly<Record<string, string>>): string {
  const parent = mkdtempSync(join(tmpdir(), 'imago-tests-gate-'));
  made.push(parent);
  mkdirSync(join(parent, 'node_modules'));
  symlinkSync(VITEST, join(parent, 'node_modules', 'vitest'));
  const root = join(parent, 'repo');
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

function definitions(file: string, code: string): string {
  const categories = { business: true, validation: false, contract: false };
  return JSON.stringify({ version: 1, targets: { [file]: { code, categories, level: 'unit' } } });
}

function baseline(id: string, file: string): string {
  return JSON.stringify({
    version: 1,
    cases: { [id]: { spec: file, assertions: 1 } },
    mutation: {},
  });
}

function spec(name: string, id: string): string {
  return [
    "import { describe, expect, test } from 'vitest';",
    `import { ${name} } from './${name}.js';`,
    `describe('${name}', () => {`,
    `  test('[${id}] works', () => {`,
    `    expect(${name}(2)).toBe(4);`,
    '  });',
    '});',
    '',
  ].join('\n');
}

const KERNEL = 'src/shared/kernel';
const APP: Readonly<Record<string, string>> = {
  'vitest.config.mts': "export default { test: { include: ['src/**/*.spec.ts'] } };\n",
  [`${KERNEL}/double.ts`]: 'export const double = (value: number): number => value * 2;\n',
  [`${KERNEL}/double.business.unit.spec.ts`]: spec('double', 'DOUBLE-BUS-U01'),
  '.imago/tests/definitions.json': definitions(`${KERNEL}/double.ts`, 'DOUBLE'),
};
const APP_BASELINE = baseline('DOUBLE-BUS-U01', `${KERNEL}/double.business.unit.spec.ts`);
const SQUARE_BASELINE = baseline('SQUARE-BUS-U01', 'src/square.business.unit.spec.ts');
const TOOL: Readonly<Record<string, string>> = {
  'tools/mini/src/square.ts': 'export const square = (value: number): number => value * value;\n',
  'tools/mini/src/square.business.unit.spec.ts': spec('square', 'SQUARE-BUS-U01'),
  'tools/mini/.imago/tests/definitions.json': definitions('src/square.ts', 'SQUARE'),
};

function manifest(tools: Manifest['tools']): Manifest {
  const folders = {
    'shared/kernel': { role: 'kernel', description: 'O núcleo compartilhado do fixture.' },
  } as const;
  return {
    version: 1,
    app: { entries: {}, folders, packages: { shared: [], main: [], preload: [], renderer: [] } },
    tools,
  };
}

const appOnly = manifest({});
const withTool = manifest({ mini: { folders: { '.': 'A pasta única da ferramenta.' } } });

describe('checkTestsGate', () => {
  test('[TESTS-BUS-U01] passing specs with a matching baseline pass, counting the cases', async () => {
    const root = repository({ ...APP, '.imago/tests/baseline.json': APP_BASELINE });
    expect(await checkTestsGate(root, appOnly, { mutation: 'off', base: undefined })).toStrictEqual(
      { name: 'tests', status: 'pass', detail: '1 casos', problems: [] },
    );
  }, 60_000);

  test('[TESTS-BUS-U02] the baseline is compared: a stale one fails the gate', async () => {
    const root = repository(APP);
    expect(await checkTestsGate(root, appOnly, { mutation: 'off', base: undefined })).toStrictEqual(
      {
        name: 'tests',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'IMAGO-T016',
            location: '.imago/tests/baseline.json',
            message: 'A baseline não bate com as specs atuais.',
            hint: 'Rode `pnpm test` para gravá-la.',
          },
        ],
      },
    );
  }, 60_000);

  test('[TESTS-BUS-U03] cases and problems of every package add up', async () => {
    const root = repository({ ...APP, ...TOOL, '.imago/tests/baseline.json': APP_BASELINE });
    expect(
      await checkTestsGate(root, withTool, { mutation: 'off', base: undefined }),
    ).toStrictEqual({
      name: 'tests',
      status: 'fail',
      detail: '1 problema(s)',
      problems: [
        {
          code: 'IMAGO-T016',
          location: 'tools/mini/.imago/tests/baseline.json',
          message: 'A baseline não bate com as specs atuais.',
          hint: 'Rode `pnpm test` para gravá-la.',
        },
      ],
    });
  }, 60_000);

  test('[TESTS-BUS-U04] two passing packages count all their cases', async () => {
    const root = repository({
      ...APP,
      ...TOOL,
      '.imago/tests/baseline.json': APP_BASELINE,
      'tools/mini/.imago/tests/baseline.json': SQUARE_BASELINE,
    });
    expect(
      await checkTestsGate(root, withTool, { mutation: 'off', base: undefined }),
    ).toStrictEqual({ name: 'tests', status: 'pass', detail: '2 casos', problems: [] });
  }, 60_000);

  test('[TESTS-BUS-U05] with --mutation changed the base must be known to git', async () => {
    const root = repository(APP);
    await expect(
      checkTestsGate(root, appOnly, { mutation: 'changed', base: 'nope' }),
    ).rejects.toThrow('Base desconhecida "nope": o git não compara a branch com ela.');
  });

  test('[TESTS-BUS-U06] without --mutation changed the base is not looked at', async () => {
    const root = repository({ ...APP, '.imago/tests/baseline.json': APP_BASELINE });
    expect(await checkTestsGate(root, appOnly, { mutation: 'off', base: 'nope' })).toStrictEqual({
      name: 'tests',
      status: 'pass',
      detail: '1 casos',
      problems: [],
    });
  }, 60_000);

  test('[TESTS-BUS-U07] --mutation changed with nothing changed mutates nothing', async () => {
    const root = repository({ ...APP, '.imago/tests/baseline.json': APP_BASELINE });
    expect(
      await checkTestsGate(root, appOnly, { mutation: 'changed', base: undefined }),
    ).toStrictEqual({ name: 'tests', status: 'pass', detail: '1 casos', problems: [] });
  }, 60_000);
});
