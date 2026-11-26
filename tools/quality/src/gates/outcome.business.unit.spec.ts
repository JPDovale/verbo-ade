import { describe, expect, test } from 'vitest';
import { outcomeOf } from './outcome.js';

const found = { code: 'format', location: 'src/a.ts', message: 'Sem formato.', hint: 'Formate.' };

describe('outcomeOf', () => {
  test('[OUTCOM-BUS-U01] no problems pass with the pass detail', () => {
    expect(outcomeOf('format', [], 'tudo formatado')).toStrictEqual({
      name: 'format',
      status: 'pass',
      detail: 'tudo formatado',
      problems: [],
    });
  });

  test('[OUTCOM-BUS-U02] problems fail, counted in the default detail', () => {
    expect(outcomeOf('format', [found, found], 'tudo formatado')).toStrictEqual({
      name: 'format',
      status: 'fail',
      detail: '2 problema(s)',
      problems: [found, found],
    });
  });

  test('[OUTCOM-BUS-U03] a given fail detail replaces the count', () => {
    expect(outcomeOf('lint', [found], 'ok', 'o oxlint quebrou')).toStrictEqual({
      name: 'lint',
      status: 'fail',
      detail: 'o oxlint quebrou',
      problems: [found],
    });
  });

  test('[OUTCOM-BUS-U04] the fail detail is ignored when nothing is wrong', () => {
    expect(outcomeOf('lint', [], 'ok', 'o oxlint quebrou')).toStrictEqual({
      name: 'lint',
      status: 'pass',
      detail: 'ok',
      problems: [],
    });
  });
});
