import { describe, expect, test } from 'vitest';
import { thrown } from './log';

describe('thrown', () => {
  test('[LOG3-BUS-U01] an exception becomes its stack', () => {
    const error = new Error('quebrou');
    expect(thrown(error)).toBe(error.stack);
  });

  test('[LOG3-BUS-U02] an app error becomes its code and its message', () => {
    expect(thrown({ code: 'git-timeout', message: 'O git não respondeu.' })).toBe(
      'git-timeout: O git não respondeu.',
    );
  });

  test('[LOG3-BUS-U03] a message without a code, a text and any other value', () => {
    expect([
      thrown({ message: 'sem código' }),
      thrown('texto'),
      thrown({ n: 1 }),
      thrown(7),
    ]).toStrictEqual(['sem código', 'texto', '{"n":1}', '7']);
  });

  test('[LOG3-BUS-U04] a value that JSON cannot write still becomes text', () => {
    expect([undefined, Symbol('s')].map((value) => thrown(value))).toStrictEqual([
      'undefined',
      'Symbol(s)',
    ]);
  });
});
