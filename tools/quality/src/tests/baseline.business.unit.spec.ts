import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  BASELINE_FILE,
  baselineProblems,
  caseLosses,
  readBaseline,
  writeBaseline,
  type Baseline,
} from './baseline.js';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-baseline-'));
  dirs.push(dir);
  return dir;
}

const A = { spec: 'src/a.business.unit.spec.ts', assertions: 2 };
const B = { spec: 'src/b.business.unit.spec.ts', assertions: 1 };
function baseline(cases: Baseline['cases']): Baseline {
  return { version: 1, cases };
}

const T015_HINT =
  'Restaure o caso. Se a perda é intencional, uma pessoa roda `pnpm test --accept-losses` e aprova o commit.';

describe('readBaseline and writeBaseline', () => {
  test('[BASELI-BUS-U01] the baseline lives in .quality/tests/baseline.json', () => {
    expect(BASELINE_FILE).toBe('.quality/tests/baseline.json');
  });

  test('[BASELI-BUS-U02] a package without baseline has an empty one', () => {
    expect(readBaseline(tempRoot())).toStrictEqual({ version: 1, cases: {} });
  });

  test('[BASELI-BUS-U03] the baseline is written sorted and read back', () => {
    const root = tempRoot();
    writeBaseline(root, baseline({ 'B-BUS-U01': B, 'A-BUS-U01': A }));
    const content = { version: 1, cases: { 'A-BUS-U01': A, 'B-BUS-U01': B } };
    expect(readFileSync(join(root, BASELINE_FILE), 'utf8')).toBe(
      `${JSON.stringify(content, null, 2)}\n`,
    );
    expect(readBaseline(root)).toStrictEqual(content);
  });

  test('[BASELI-BUS-U04] a baseline outside the schema is refused', () => {
    const root = tempRoot();
    mkdirSync(join(root, '.quality/tests'), { recursive: true });
    writeFileSync(
      join(root, BASELINE_FILE),
      JSON.stringify({ version: 1, cases: {}, extra: true }),
    );
    expect(() => readBaseline(root)).toThrow('Unrecognized key: \\"extra\\"');
  });
});

describe('caseLosses', () => {
  test('[BASELI-BUS-U05] a vanished case and a case with fewer assertions are losses', () => {
    expect(
      caseLosses({ 'A-BUS-U01': A, 'B-BUS-U01': B }, { 'A-BUS-U01': { ...A, assertions: 1 } }),
    ).toStrictEqual([
      'o caso A-BUS-U01 caiu de 2 para 1 asserções',
      'o caso B-BUS-U01 (src/b.business.unit.spec.ts) sumiu',
    ]);
  });

  test('[BASELI-BUS-U06] the same or more assertions, and new cases, are no loss', () => {
    expect(
      caseLosses(
        { 'A-BUS-U01': A, 'B-BUS-U01': B },
        { 'A-BUS-U01': A, 'B-BUS-U01': { ...B, assertions: 3 }, 'C-BUS-U01': B },
      ),
    ).toStrictEqual([]);
  });
});

describe('baselineProblems', () => {
  test('[BASELI-BUS-U08] losses are a T015 and hide the T016', () => {
    expect(
      baselineProblems('pkg/b.json', baseline({ 'A-BUS-U01': A, 'B-BUS-U01': B }), {
        'A-BUS-U01': { ...A, assertions: 1 },
        'C-BUS-U01': B,
      }),
    ).toStrictEqual([
      {
        code: 'IMAGO-T015',
        location: 'pkg/b.json',
        message: 'Perda de teste: o caso A-BUS-U01 caiu de 2 para 1 asserções.',
        hint: T015_HINT,
      },
      {
        code: 'IMAGO-T015',
        location: 'pkg/b.json',
        message: 'Perda de teste: o caso B-BUS-U01 (src/b.business.unit.spec.ts) sumiu.',
        hint: T015_HINT,
      },
    ]);
  });

  test('[BASELI-BUS-U09] a baseline that differs from the specs without losses is a T016', () => {
    expect(
      baselineProblems('pkg/b.json', baseline({ 'A-BUS-U01': A }), {
        'A-BUS-U01': { ...A, assertions: 3 },
      }),
    ).toStrictEqual([
      {
        code: 'IMAGO-T016',
        location: 'pkg/b.json',
        message: 'A baseline não bate com as specs atuais.',
        hint: 'Rode `pnpm test` para gravá-la.',
      },
    ]);
  });

  test('[BASELI-BUS-U10] the same cases, in any order, have no problems', () => {
    expect(
      baselineProblems('pkg/b.json', baseline({ 'B-BUS-U01': B, 'A-BUS-U01': A }), {
        'B-BUS-U01': B,
        'A-BUS-U01': A,
      }),
    ).toStrictEqual([]);
  });
});
