import { describe, expect, test } from 'vitest';
import type { TestPackage } from './packages.js';
import { caseResults, failureProblems, vitestArgs, type CaseResult } from './results.js';

const PLAIN: TestPackage = {
  name: 'kit',
  dir: 'tools/kit',
  root: '/repo/tools/kit',
  vitestConfig: undefined,
  mutationConfig: undefined,
};
const CONFIGURED: TestPackage = {
  ...PLAIN,
  vitestConfig: 'vitest.config.mts',
  mutationConfig: 'vitest.mutation.config.mts',
};

describe('vitestArgs', () => {
  test('[RESULT-BUS-U01] without related files every spec of src runs, reported as JSON to the given file', () => {
    expect(vitestArgs(PLAIN, '/tmp/out/report.json')).toStrictEqual([
      'run',
      '--dir',
      'src',
      '--reporter=json',
      '--outputFile=/tmp/out/report.json',
    ]);
  });

  test('[RESULT-BUS-U02] with related files only their specs run, by the test config of the package', () => {
    expect(vitestArgs(CONFIGURED, '/o.json', ['src/a.ts', 'src/b.ts'])).toStrictEqual([
      'related',
      'src/a.ts',
      'src/b.ts',
      '--run',
      '--passWithNoTests',
      '--config',
      'vitest.config.mts',
      '--reporter=json',
      '--outputFile=/o.json',
    ]);
  });
});

describe('caseResults', () => {
  test('[RESULT-BUS-U03] every case of every file, with the spec relative to the package and the failures joined', () => {
    const report = {
      testResults: [
        {
          name: '/repo/tools/kit/src/x/a.spec.ts',
          status: 'failed',
          assertionResults: [
            { title: 'passa', status: 'passed', failureMessages: [] },
            { title: 'falha', status: 'failed', failureMessages: ['Erro: um', 'Erro: dois'] },
          ],
        },
        {
          name: '/repo/tools/kit/src/b.spec.ts',
          assertionResults: [{ title: 'pula', status: 'skipped' }],
        },
      ],
    };
    expect(caseResults('/repo/tools/kit', report)).toStrictEqual([
      { spec: 'src/x/a.spec.ts', title: 'passa', status: 'passed', failure: '' },
      {
        spec: 'src/x/a.spec.ts',
        title: 'falha',
        status: 'failed',
        failure: 'Erro: um\nErro: dois',
      },
      { spec: 'src/b.spec.ts', title: 'pula', status: 'skipped', failure: '' },
    ]);
  });

  test('[RESULT-BUS-U04] a failed file without cases is one failed case for the file, with its message', () => {
    const report = {
      testResults: [
        { name: '/r/src/a.spec.ts', status: 'failed', message: 'quebrou', assertionResults: [] },
        { name: '/r/src/b.spec.ts', status: 'failed' },
      ],
    };
    expect(caseResults('/r', report)).toStrictEqual([
      { spec: 'src/a.spec.ts', title: '(arquivo)', status: 'failed', failure: 'quebrou' },
      { spec: 'src/b.spec.ts', title: '(arquivo)', status: 'failed', failure: '' },
    ]);
  });

  test('[RESULT-BUS-U05] a file without cases that did not fail, or a report without files, has no cases', () => {
    expect(
      caseResults('/r', { testResults: [{ name: '/r/src/a.spec.ts', status: 'passed' }] }),
    ).toStrictEqual([]);
    expect(caseResults('/r', {})).toStrictEqual([]);
  });

  test('[RESULT-BUS-U06] Windows separators in the spec path become slashes', () => {
    const report = {
      testResults: [
        {
          name: '/r/src\\win\\a.spec.ts',
          assertionResults: [{ title: 'ok', status: 'passed' }],
        },
      ],
    };
    expect(caseResults('/r', report)).toStrictEqual([
      { spec: 'src/win/a.spec.ts', title: 'ok', status: 'passed', failure: '' },
    ]);
  });
});

describe('failureProblems', () => {
  test('[RESULT-BUS-U07] every case that did not pass is a T014 with the first line of its failure', () => {
    const results: CaseResult[] = [
      { spec: 'src/a.spec.ts', title: 'ok', status: 'passed', failure: '' },
      { spec: 'src/a.spec.ts', title: 'quebra', status: 'failed', failure: 'Erro: x\n  at y' },
      { spec: 'src/b.spec.ts', title: 'pula', status: 'skipped', failure: '' },
    ];
    const hint = 'Corrija o código (ou a spec, se ela estiver errada).';
    expect(failureProblems('tools/q/', results)).toStrictEqual([
      {
        code: 'IMAGO-T014',
        location: 'tools/q/src/a.spec.ts',
        message: 'O caso "quebra" falhou: Erro: x',
        hint,
      },
      {
        code: 'IMAGO-T014',
        location: 'tools/q/src/b.spec.ts',
        message: 'O caso "pula" não passou (skipped): ',
        hint,
      },
    ]);
  });

  test('[RESULT-BUS-U08] only passing cases have no problems', () => {
    expect(
      failureProblems('', [{ spec: 'src/a.spec.ts', title: 'ok', status: 'passed', failure: '' }]),
    ).toStrictEqual([]);
  });
});
