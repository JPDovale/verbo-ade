import { describe, expect, test } from 'vitest';
import { formatOutcome, formatProblem, formatSummary } from './report.js';

const lintProblem = {
  code: 'eslint(no-console)',
  location: 'src/a.ts:3',
  message: 'Unexpected console statement.',
  hint: 'Tire o console.',
};

describe('formatProblem', () => {
  test('[REPORT-BUS-U01] shows the code, the location, the message and the hint', () => {
    expect(formatProblem(lintProblem)).toBe(
      '    eslint(no-console)  src/a.ts:3\n      Unexpected console statement.\n      → Tire o console.',
    );
  });
});

describe('formatOutcome', () => {
  test('[REPORT-BUS-U02] a passing gate is one line with the check mark and the padded name', () => {
    expect(formatOutcome({ name: 'lint', status: 'pass', detail: 'ok', problems: [] })).toBe(
      '✔ lint         ok',
    );
  });

  test('[REPORT-BUS-U03] a skipped gate gets the dash', () => {
    expect(formatOutcome({ name: 'tests', status: 'skip', detail: 'nada', problems: [] })).toBe(
      '– tests        nada',
    );
  });

  test('[REPORT-BUS-U04] a failing gate lists every problem under the head line', () => {
    const outcome = {
      name: 'lint',
      status: 'fail',
      detail: '2 problema(s)',
      problems: [lintProblem, { ...lintProblem, location: 'src/b.ts:9' }],
    } as const;
    expect(formatOutcome(outcome)).toBe(
      [
        '✖ lint         2 problema(s)',
        '    eslint(no-console)  src/a.ts:3\n      Unexpected console statement.\n      → Tire o console.',
        '    eslint(no-console)  src/b.ts:9\n      Unexpected console statement.\n      → Tire o console.',
      ].join('\n'),
    );
  });

  test('[REPORT-BUS-U05] a name longer than the column is not cut', () => {
    expect(
      formatOutcome({ name: 'a-very-long-gate', status: 'pass', detail: 'ok', problems: [] }),
    ).toBe('✔ a-very-long-gate ok');
  });
});

describe('formatSummary', () => {
  test('[REPORT-BUS-U06] all passing (or skipped) gates are counted', () => {
    expect(
      formatSummary([
        { name: 'lint', status: 'pass', detail: '', problems: [] },
        { name: 'tests', status: 'skip', detail: '', problems: [] },
      ]),
    ).toBe('\nTodos os gates passaram (2).');
  });

  test('[REPORT-BUS-U07] no gates at all also pass', () => {
    expect(formatSummary([])).toBe('\nTodos os gates passaram (0).');
  });

  test('[REPORT-BUS-U08] the failing gates are named, in order', () => {
    expect(
      formatSummary([
        { name: 'types', status: 'fail', detail: '', problems: [] },
        { name: 'lint', status: 'pass', detail: '', problems: [] },
        { name: 'format', status: 'fail', detail: '', problems: [] },
      ]),
    ).toBe('\nReprovado em: types, format.');
  });
});
