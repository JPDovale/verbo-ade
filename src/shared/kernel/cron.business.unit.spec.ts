import { describe, expect, test } from 'vitest';
import type { Ok } from './result';
import { lastRun, nextRun, parseCron, validTimezone, type Cron } from './cron';

const SAO_PAULO = 'America/Sao_Paulo';

/** Um cron que nunca dispara: só o lugar de uma expressão que não se leu (o caso já falha antes). */
const NEVER: Cron = {
  minutes: [],
  hours: [],
  days: [],
  months: [],
  weekdays: [],
  daysLimited: false,
  weekdaysLimited: false,
};

/** O cron de uma expressão que se lê (as que não se leem têm os próprios casos). */
function cronOf(expression: string): Cron {
  const parsed = parseCron(expression);
  expect(parsed.ok).toBe(true);
  return [parsed].filter((read): read is Ok<Cron> => read.ok).map((read) => read.value)[0] ?? NEVER;
}

function next(expression: string, after: string, timezone = 'UTC'): number | null {
  return nextRun(cronOf(expression), Date.parse(after), timezone);
}

function last(expression: string, atOrBefore: string, timezone = 'UTC'): number | null {
  return lastRun(cronOf(expression), Date.parse(atOrBefore), timezone);
}

const at = (iso: string): number => Date.parse(iso);

describe('cron', () => {
  test('[CRON-BUS-U01] reads the five fields, with the weekday restricted', () => {
    expect(parseCron('0 9 * * 1-5')).toStrictEqual({
      ok: true,
      value: {
        minutes: [0],
        hours: [9],
        days: Array.from({ length: 31 }, (_, index) => index + 1),
        months: Array.from({ length: 12 }, (_, index) => index + 1),
        weekdays: [1, 2, 3, 4, 5],
        daysLimited: false,
        weekdaysLimited: true,
      },
    });
  });

  test('[CRON-BUS-U02] reads steps, lists, names and the Sunday written as 7', () => {
    const cron = cronOf('*/20 8,18 1-10/3 jan,JUL sat-7');
    expect(cron.minutes).toStrictEqual([0, 20, 40]);
    expect(cron.hours).toStrictEqual([8, 18]);
    expect(cron.days).toStrictEqual([1, 4, 7, 10]);
    expect(cron.months).toStrictEqual([1, 7]);
    expect(cron.weekdays).toStrictEqual([0, 6]);
  });

  test('[CRON-BUS-U03] reads the usual shortcuts', () => {
    expect(parseCron('@daily')).toStrictEqual(parseCron('0 0 * * *'));
    expect(parseCron(' @Weekly ')).toStrictEqual(parseCron('0 0 * * 0'));
  });

  test('[CRON-BUS-U04] refuses an expression without the five fields', () => {
    expect(parseCron('0 9 * *')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-cron',
        message:
          'Use os cinco campos do cron: minuto, hora, dia do mês, mês e dia da semana (ex.: "0 9 * * 1-5").',
      },
    });
  });

  test('[CRON-BUS-U05] refuses a value out of the range of the field', () => {
    expect(parseCron('60 * * * *')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-cron', message: 'O minuto "60" sai da faixa de 0 a 59.' },
    });
  });

  test('[CRON-BUS-U18] each field is named with its own article', () => {
    expect(parseCron('0 24 * * *')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-cron', message: 'A hora "24" sai da faixa de 0 a 23.' },
    });
  });

  test('[CRON-BUS-U06] refuses a step that is not a positive number, and a name it does not know', () => {
    expect(parseCron('*/0 * * * *')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-cron', message: 'O minuto "*/0" não é um valor do cron.' },
    });
    expect(parseCron('0 9 * * seg')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-cron', message: 'O dia da semana "seg" não é um valor do cron.' },
    });
  });

  test('[CRON-BUS-U07] the next time skips the weekend', () => {
    expect(next('0 9 * * 1-5', '2026-12-03T10:00:00.000Z')).toBe(at('2026-12-04T09:00:00.000Z'));
    expect(next('0 9 * * 1-5', '2026-12-04T10:00:00.000Z')).toBe(at('2026-12-07T09:00:00.000Z'));
  });

  test('[CRON-BUS-U08] the next time is strictly after, even on the very minute', () => {
    expect(next('*/15 * * * *', '2026-12-03T10:15:00.000Z')).toBe(at('2026-12-03T10:30:00.000Z'));
    expect(next('*/15 * * * *', '2026-12-03T10:14:59.000Z')).toBe(at('2026-12-03T10:15:00.000Z'));
  });

  test('[CRON-BUS-U09] the hours are the wall clock of the time zone', () => {
    expect(next('0 9 * * *', '2026-12-03T13:00:00.000Z', SAO_PAULO)).toBe(
      at('2026-12-04T12:00:00.000Z'),
    );
    expect(next('0 9 * * *', '2026-12-03T11:59:00.000Z', SAO_PAULO)).toBe(
      at('2026-12-03T12:00:00.000Z'),
    );
  });

  test('[CRON-BUS-U10] the last time counts the instant itself, and goes back over days', () => {
    expect(last('0 9 * * *', '2026-12-03T12:00:00.000Z', SAO_PAULO)).toBe(
      at('2026-12-03T12:00:00.000Z'),
    );
    expect(last('0 9 * * *', '2026-12-03T11:59:00.000Z', SAO_PAULO)).toBe(
      at('2026-12-02T12:00:00.000Z'),
    );
    expect(last('0 9 * * 1-5', '2026-12-06T20:00:00.000Z')).toBe(at('2026-12-04T09:00:00.000Z'));
  });

  test('[CRON-BUS-U11] with the day of the month and the weekday restricted, either one is enough', () => {
    expect(next('0 0 1 * mon', '2026-12-03T00:00:00.000Z')).toBe(at('2026-12-07T00:00:00.000Z'));
    expect(next('0 0 1 * mon', '2026-12-28T12:00:00.000Z')).toBe(at('2027-01-01T00:00:00.000Z'));
  });

  test('[CRON-BUS-U12] a date that never comes has no next nor last time', () => {
    expect(next('0 0 30 2 *', '2026-12-03T00:00:00.000Z')).toBe(null);
    expect(last('0 0 30 2 *', '2026-12-03T00:00:00.000Z')).toBe(null);
  });

  test('[CRON-BUS-U13] a 29th of February comes in a leap year', () => {
    expect(next('0 12 29 2 *', '2026-12-03T00:00:00.000Z')).toBe(at('2028-02-29T12:00:00.000Z'));
  });

  test('[CRON-BUS-U15] knows the time zones of the IANA', () => {
    expect(validTimezone(SAO_PAULO)).toBe(true);
    expect(validTimezone('Marte/Base')).toBe(false);
  });

  test('[CRON-BUS-U16] keeps the wall clock across a change of daylight saving time', () => {
    expect(next('0 9 * * *', '2026-03-07T15:00:00.000Z', 'America/New_York')).toBe(
      at('2026-03-08T13:00:00.000Z'),
    );
    expect(next('0 9 * * *', '2026-11-01T00:00:00.000Z', 'America/New_York')).toBe(
      at('2026-11-01T14:00:00.000Z'),
    );
  });

  test('[CRON-BUS-U17] the time that does not exist when the clock jumps forward runs right after the jump', () => {
    expect(next('30 2 * * *', '2026-03-08T05:00:00.000Z', 'America/New_York')).toBe(
      at('2026-03-08T07:30:00.000Z'),
    );
    expect(next('30 1 * * *', '2026-11-01T04:00:00.000Z', 'America/New_York')).toBe(
      at('2026-11-01T05:30:00.000Z'),
    );
  });
});
