import { describe, expect, test } from 'vitest';
import { at, problem } from './problem.js';

describe('problem', () => {
  test('[PROBLE-BUS-U01] a problem keeps the code, the location, the message and the hint', () => {
    expect(problem('VERBO-X001', 'src/a.ts:3', 'Algo errado.', 'Corrija.')).toStrictEqual({
      code: 'VERBO-X001',
      location: 'src/a.ts:3',
      message: 'Algo errado.',
      hint: 'Corrija.',
    });
  });
});

describe('at', () => {
  test('[PROBLE-BUS-U02] a file with a line becomes file:line', () => {
    expect(at('src/a.ts', 12)).toBe('src/a.ts:12');
  });

  test('[PROBLE-BUS-U03] a file without a line stays the file alone', () => {
    expect(at('src/a.ts')).toBe('src/a.ts');
  });

  test('[PROBLE-BUS-U04] line zero is still a line', () => {
    expect(at('src/a.ts', 0)).toBe('src/a.ts:0');
  });
});
