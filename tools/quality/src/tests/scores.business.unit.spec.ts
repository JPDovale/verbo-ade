import { describe, expect, test } from 'vitest';
import type { TestPackage } from './packages.js';
import {
  concurrency,
  fileMutations,
  ignorePatterns,
  mutateEntries,
  mutationProblems,
  vitestOptions,
  type FileMutation,
  type MutantResult,
} from './scores.js';

const ROOT = '/repo/tools/kit';

function mutant(
  file: string,
  line: number,
  status: string,
  extra: Partial<MutantResult> = {},
): MutantResult {
  return {
    fileName: `${ROOT}/${file}`,
    status,
    mutatorName: 'Mutator',
    location: { start: { line } },
    ...extra,
  };
}

function mutation(
  file: string,
  score: number,
  survivors: readonly string[] = [],
  partial = false,
): FileMutation {
  return { file, partial, score, mutants: 10, survived: survivors.length, survivors };
}

const HINT =
  'Escreva o caso que distingue o mutante do código real (ele precisa falhar no mutante).';

describe('fileMutations', () => {
  test('[SCORES-BUS-U01] scores each target from its killed and surviving mutants, survivors by line', () => {
    const results = [
      mutant('src/a.ts', 9, 'Survived', { replacement: 'x' }),
      mutant('src/a.ts', 1, 'Killed', { replacement: 'k' }),
      mutant('src/a.ts', 2, 'NoCoverage', { replacement: 'y' }),
      mutant('src/a.ts', 3, 'Timeout', { replacement: 't' }),
      mutant('src/a.ts', 4, 'CompileError', { replacement: 'c' }),
      mutant('src/a.ts', 5, 'Survived'),
      mutant('src/b.ts', 1, 'Survived', { replacement: 'b' }),
    ];
    expect(fileMutations(ROOT, [{ file: 'src/a.ts', lines: 'all' }], results)).toStrictEqual([
      {
        file: 'src/a.ts',
        partial: false,
        score: 40,
        mutants: 5,
        survived: 3,
        survivors: ['linha 2: Mutator → y', 'linha 5: Mutator → ', 'linha 9: Mutator → x'],
      },
    ]);
  });

  test('[SCORES-BUS-U02] the score keeps one decimal, and a file without mutants scores 100', () => {
    const results = [
      mutant('src/a.ts', 1, 'Killed'),
      mutant('src/a.ts', 2, 'Killed'),
      mutant('src/a.ts', 3, 'Survived', { replacement: 's' }),
    ];
    expect(
      fileMutations(
        ROOT,
        [
          { file: 'src/a.ts', lines: [[1, 3]] },
          { file: 'src/none.ts', lines: 'all' },
        ],
        results,
      ),
    ).toStrictEqual([
      {
        file: 'src/a.ts',
        partial: true,
        score: 66.7,
        mutants: 3,
        survived: 1,
        survivors: ['linha 3: Mutator → s'],
      },
      { file: 'src/none.ts', partial: false, score: 100, mutants: 0, survived: 0, survivors: [] },
    ]);
  });

  test('[SCORES-BUS-U03] the replacement is shown on one line, cut at 50 characters', () => {
    const long = `{\n  first:   1,\t\tsecond: 2, ${'z'.repeat(60)}`;
    const results = [mutant('src/a.ts', 7, 'Survived', { replacement: long })];
    expect(
      fileMutations(ROOT, [{ file: 'src/a.ts', lines: 'all' }], results).map(
        (item) => item.survivors,
      ),
    ).toStrictEqual([[`linha 7: Mutator → { first: 1, second: 2, ${'z'.repeat(27)}`]]);
  });

  test('[SCORES-BUS-U04] Windows separators in the mutant path still match the target', () => {
    const results = [mutant('', 1, 'Killed', { fileName: `${ROOT}/src\\win\\a.ts` })];
    expect(
      fileMutations(ROOT, [{ file: 'src/win/a.ts', lines: 'all' }], results).map(
        (item) => item.mutants,
      ),
    ).toStrictEqual([1]);
  });
});

describe('mutateEntries', () => {
  test('[SCORES-BUS-U05] a whole file is one entry, line ranges are one entry each', () => {
    expect(
      mutateEntries([
        { file: 'src/a.ts', lines: 'all' },
        {
          file: 'src/b.ts',
          lines: [
            [2, 4],
            [9, 9],
          ],
        },
      ]),
    ).toStrictEqual(['src/a.ts', 'src/b.ts:2-4', 'src/b.ts:9-9']);
  });
});

describe('mutationProblems', () => {
  test('[SCORES-BUS-U06] a new target below 80 is a T017 listing up to five survivors', () => {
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

  test('[SCORES-BUS-U07] a new target at 80 or more has no problem', () => {
    expect(
      mutationProblems('', [mutation('src/a.ts', 80), mutation('src/b.ts', 100)], {}),
    ).toStrictEqual([]);
  });

  test('[SCORES-BUS-U08] a recorded score that dropped is a T018, even above 80', () => {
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

  test('[SCORES-BUS-U09] a recorded score kept or raised has no problem, even below 80', () => {
    const recorded = {
      'src/a.ts': { score: 50, mutants: 10, survived: 5 },
      'src/b.ts': { score: 40, mutants: 10, survived: 6 },
    };
    expect(
      mutationProblems('', [mutation('src/a.ts', 50), mutation('src/b.ts', 60)], recorded),
    ).toStrictEqual([]);
  });

  test('[SCORES-BUS-U10] the changed lines below 80 are a T017, whatever was recorded', () => {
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

  test('[SCORES-BUS-U11] the changed lines at 80 or more pass, even under a higher recorded score', () => {
    const recorded = { 'src/a.ts': { score: 100, mutants: 10, survived: 0 } };
    expect(
      mutationProblems('', [mutation('src/a.ts', 80, ['linha 3: X → y'], true)], recorded),
    ).toStrictEqual([]);
  });
});

describe('Stryker options', () => {
  const tool: TestPackage = {
    name: 'kit',
    dir: 'tools/kit',
    root: ROOT,
    vitestConfig: 'vitest.config.mts',
    mutationConfig: 'vitest.mutation.config.mts',
  };

  test('[SCORES-BUS-U12] Vitest runs in forks, by the mutation config or else the specs of src', () => {
    expect(vitestOptions(tool)).toStrictEqual({
      configFile: 'vitest.mutation.config.mts',
      pool: 'forks',
    });
    expect(vitestOptions({ ...tool, mutationConfig: undefined })).toStrictEqual({
      dir: 'src',
      pool: 'forks',
    });
  });

  test('[SCORES-BUS-U13] the sandbox leaves out the build folders, and a tool also its tsconfig', () => {
    const always = ['out', 'dist', 'tools', '.quality', 'resources', 'build'];
    expect(ignorePatterns({ ...tool, dir: '' })).toStrictEqual(always);
    expect(ignorePatterns(tool)).toStrictEqual([...always, 'tsconfig.json']);
  });

  test('[SCORES-BUS-U14] every core but one runs mutants, and at least one', () => {
    expect(concurrency(8)).toBe(7);
    expect(concurrency(1)).toBe(1);
  });
});
