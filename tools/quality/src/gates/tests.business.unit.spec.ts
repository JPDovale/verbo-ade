import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { ChangedLines } from '../shared/git.js';
import type { Manifest } from '../shared/manifest.js';
import type { checkTests, TestOptions } from '../tests/gate.js';
import { checkTestsGate } from './tests.js';

type PackageRun = ReturnType<typeof checkTests>[number];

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
    pkg: { name, dir: '', root: '/r', vitestConfig: undefined },
    problems: [],
    cases: Object.fromEntries(entries),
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
      return [...runs];
    },
  };
  return { tools, bases, options };
}

const CHANGED_ONLY = { base: undefined, full: false } as const;

describe('checkTestsGate', () => {
  test('[TESTS-BUS-U01] passing packages pass, counting the cases of all of them', () => {
    const { tools } = fakes([pkgRun('app', 1), pkgRun('mini', 2)]);
    expect(checkTestsGate('/r', MANIFEST, CHANGED_ONLY, tools)).toStrictEqual({
      name: 'tests',
      status: 'pass',
      detail: '3 casos',
      problems: [],
    });
  });

  test('[TESTS-BUS-U02] the problems of every package add up and fail the gate', () => {
    const other = { ...STALE, location: '.quality/tests/baseline.json' };
    const { tools } = fakes([
      pkgRun('app', 1, { problems: [other] }),
      pkgRun('mini', 1, { problems: [STALE] }),
    ]);
    expect(checkTestsGate('/r', MANIFEST, CHANGED_ONLY, tools)).toStrictEqual({
      name: 'tests',
      status: 'fail',
      detail: '2 problema(s)',
      problems: [other, STALE],
    });
  });

  test('[TESTS-BUS-U04] the baseline is compared, and only the specs affected by the changed files run', () => {
    const { tools, bases, options } = fakes([pkgRun('app', 1)]);
    checkTestsGate('/r', MANIFEST, { base: 'main', full: false }, tools);
    expect(bases).toStrictEqual(['main']);
    expect(options).toStrictEqual([
      { compareBaseline: true, scope: new Set(['src/a.ts', 'src/b.ts']) },
    ]);
  });

  test('[TESTS-BUS-U05] with --full every spec runs, without reading git', () => {
    const { tools, bases, options } = fakes([pkgRun('app', 1)]);
    checkTestsGate('/r', MANIFEST, { ...CHANGED_ONLY, full: true }, tools);
    expect(options).toStrictEqual([{ compareBaseline: true, scope: 'all' }]);
    expect(bases).toStrictEqual([]);
  });

  test('[TESTS-BUS-U06] a base unknown to git fails the gate before any spec runs', () => {
    const { tools, options } = fakes([]);
    const failing = {
      ...tools,
      changedLines: () => {
        throw new Error('Base desconhecida "nope": o git não compara a branch com ela.');
      },
    };
    expect(() =>
      checkTestsGate('/r', MANIFEST, { ...CHANGED_ONLY, base: 'nope' }, failing),
    ).toThrow('Base desconhecida "nope": o git não compara a branch com ela.');
    expect(options).toStrictEqual([]);
  });

  test('[TESTS-BUS-U07] by default it reads git and runs the real gate, which has nothing to run for a change outside the code', () => {
    const root = mkdtempSync(join(tmpdir(), 'imago-tests-gate-'));
    made.push(root);
    execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'ignore' });
    writeFileSync(join(root, 'notes.md'), '# notas\n');
    expect(checkTestsGate(root, MANIFEST, CHANGED_ONLY)).toStrictEqual({
      name: 'tests',
      status: 'pass',
      detail: '0 casos',
      problems: [],
    });
  });
});
