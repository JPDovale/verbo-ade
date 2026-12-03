import { describe, expect, test } from 'vitest';
import { civilOf, isoOf } from './calendar';

describe('calendar', () => {
  test('[KCALDR-BUS-U01] writes an instant in ISO 8601, as the clock of the server does', () => {
    expect(isoOf(0)).toBe('1970-01-01T00:00:00.000Z');
    expect(isoOf(Date.parse('2026-12-03T13:45:07.123Z'))).toBe('2026-12-03T13:45:07.123Z');
    expect(isoOf(Date.parse('1969-12-31T23:59:59.999Z'))).toBe('1969-12-31T23:59:59.999Z');
  });

  test('[KCALDR-BUS-U02] the date of a day counted from 1970, leap days included', () => {
    expect(civilOf(0)).toStrictEqual({ year: 1970, month: 1, day: 1 });
    expect(civilOf(Date.parse('2028-02-29T00:00:00.000Z') / 86_400_000)).toStrictEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
    expect(civilOf(-1)).toStrictEqual({ year: 1969, month: 12, day: 31 });
  });
});
