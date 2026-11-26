import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { ChangedLines } from '../shared/git.js';
import type { Manifest } from '../shared/manifest.js';
import type { checkTests, TestOptions } from '../tests/gate.js';
import { checkTestsGate } from './tests.js';

type PackageRun = Awaited<ReturnType<typeof checkTests>>[number];

const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {},
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

function pkgRun(name: string, cases: number, extra: Partial<PackageRun> = {}): PackageRun {
  const entries = Array.from({ length: cases }, (_, index) => [
    `${name.toUpperCase()}-BUS-U0${index + 1}`,
    { spec: 'src/a.spec.ts', assertions: 1 },
  ]);
  return {
    pkg: { name, dir: '', root: '/r', vitestConfig: undefined, mutationConfig: undefined },
    problems: [],
    cases: Object.fromEntries(entries),
    mutations: [],
    failed: false,
    ...extra,
  };
}

const STALE = {
  code: 'IMAGO-T016',
  location: 'tools/mini/.quality/tests/baseline.json',
  message: 'A baseline não bate com as specs atuais.',
  hint: 'Rode `pnpm test` para gravá-la.',
};

const CHANGED: ChangedLines = new Map<string, 'all' | readonly (readonly [number, number])[]>([
  ['src/a.ts', 'all'],
  ['src/b.ts', [[1, 2]]],
]);

/** Dublês do git e do gate de testes, que anotam com o que foram chamados. */
function fakes(runs: readonly PackageRun[], changed: ChangedLines = CHANGED) {
  const bases: (string | undefined)[] = [];
  const options: TestOptions[] = [];
  const tools = {
    changedLines: (_root: string, base?: string) => {
      bases.push(base);
      return changed;
    },
    checkTests: (_root: string, _manifest: Manifest, given: TestOptions) => {
      options.push(given);
      return Promise.resolve([...runs]);
    },
  };
  return { tools, bases, options };
}

const OFF = { mutation: 'off', base: undefined, full: false } as const;
const WHOLE = { score: 100, mutants: 1, survived: 0, survivors: [], partial: false };

describe('checkTestsGate', () => {
  test('[TESTS-BUS-U01] passing packages pass, counting the cases of all of them', async () => {
    const { tools } = fakes([pkgRun('app', 1), pkgRun('mini', 2)]);
    expect(await checkTestsGate('/r', MANIFEST, OFF, tools)).toStrictEqual({
      name: 'tests',
      status: 'pass',
      detail: '3 casos',
      problems: [],
    });
  });

  test('[TESTS-BUS-U02] the problems of every package add up and fail the gate', async () => {
    const other = { ...STALE, location: '.quality/tests/baseline.json' };
    const { tools } = fakes([
      pkgRun('app', 1, { problems: [other] }),
      pkgRun('mini', 1, { problems: [STALE] }),
    ]);
    expect(await checkTestsGate('/r', MANIFEST, OFF, tools)).toStrictEqual({
      name: 'tests',
      status: 'fail',
      detail: '2 problema(s)',
      problems: [other, STALE],
    });
  });

  test('[TESTS-BUS-U03] the files mutated in every package are counted in the detail', async () => {
    const { tools } = fakes([
      pkgRun('app', 1, { mutations: [{ ...WHOLE, file: 'src/a.ts' }] }),
      pkgRun('mini', 1, { mutations: [{ ...WHOLE, file: 'src/b.ts' }] }),
    ]);
    expect(
      await checkTestsGate('/r', MANIFEST, { ...OFF, mutation: 'changed' }, tools),
    ).toStrictEqual({
      name: 'tests',
      status: 'pass',
      detail: '2 casos, mutação em 2 arquivo(s)',
      problems: [],
    });
  });

  test('[TESTS-BUS-U04] the baseline is compared, and only the specs affected by the changed lines run', async () => {
    const { tools, bases, options } = fakes([pkgRun('app', 1)]);
    await checkTestsGate('/r', MANIFEST, { mutation: 'changed', base: 'main', full: false }, tools);
    expect(bases).toStrictEqual(['main']);
    expect(options).toStrictEqual([
      {
        mutation: 'changed',
        changed: CHANGED,
        compareBaseline: true,
        scope: new Set(['src/a.ts', 'src/b.ts']),
      },
    ]);
  });

  test('[TESTS-BUS-U05] with --full every spec runs', async () => {
    const { tools, options } = fakes([pkgRun('app', 1)]);
    await checkTestsGate('/r', MANIFEST, { ...OFF, mutation: 'all', full: true }, tools);
    expect(options).toStrictEqual([
      { mutation: 'all', changed: CHANGED, compareBaseline: true, scope: 'all' },
    ]);
  });

  test('[TESTS-BUS-U06] a base unknown to git fails the gate before any spec runs', async () => {
    const { tools, options } = fakes([]);
    const failing = {
      ...tools,
      changedLines: () => {
        throw new Error('Base desconhecida "nope": o git não compara a branch com ela.');
      },
    };
    await expect(checkTestsGate('/r', MANIFEST, { ...OFF, base: 'nope' }, failing)).rejects.toThrow(
      'Base desconhecida "nope": o git não compara a branch com ela.',
    );
    expect(options).toStrictEqual([]);
  });

  test('[TESTS-BUS-U07] by default it reads git and runs the real gate, which has nothing to run for a change outside the code', async () => {
    const root = mkdtempSync(join(tmpdir(), 'imago-tests-gate-'));
    made.push(root);
    execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'ignore' });
    writeFileSync(join(root, 'notes.md'), '# notas\n');
    expect(await checkTestsGate(root, MANIFEST, OFF)).toStrictEqual({
      name: 'tests',
      status: 'pass',
      detail: '0 casos',
      problems: [],
    });
  });
});
