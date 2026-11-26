import { describe, expect, test } from 'vitest';
import { fail, ok } from './result';

describe('result', () => {
  test('[RES-BUS-U01] ok carries the value', () => {
    expect(ok(42)).toStrictEqual({ ok: true, value: 42 });
  });

  test('[RES-BUS-U02] fail carries the error', () => {
    expect(fail({ code: 'x', message: 'y' })).toStrictEqual({
      ok: false,
      error: { code: 'x', message: 'y' },
    });
  });
});
