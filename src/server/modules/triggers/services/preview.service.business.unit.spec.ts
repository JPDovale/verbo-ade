import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { PreviewService } from './preview.service';

/** Uma quinta, às dez da manhã em UTC. */
const preview = new PreviewService(new FixedMock('2026-12-03T10:00:00.000Z'));

describe('PreviewService', () => {
  test('[TGPRVS-BUS-U01] gives the next five slots after now, in ISO 8601', () => {
    expect(preview.execute('0 9 * * 1-5', 'UTC')).toStrictEqual({
      ok: true,
      value: [
        '2026-12-04T09:00:00.000Z',
        '2026-12-07T09:00:00.000Z',
        '2026-12-08T09:00:00.000Z',
        '2026-12-09T09:00:00.000Z',
        '2026-12-10T09:00:00.000Z',
      ],
    });
  });

  test('[TGPRVS-BUS-U02] the slots are the wall clock of the timezone', () => {
    expect(preview.execute('0 9 * * *', 'America/Sao_Paulo')).toStrictEqual({
      ok: true,
      value: [
        '2026-12-03T12:00:00.000Z',
        '2026-12-04T12:00:00.000Z',
        '2026-12-05T12:00:00.000Z',
        '2026-12-06T12:00:00.000Z',
        '2026-12-07T12:00:00.000Z',
      ],
    });
  });

  test('[TGPRVS-BUS-U03] an expression that never happens has no slot', () => {
    expect(preview.execute('0 0 30 2 *', 'UTC')).toStrictEqual({ ok: true, value: [] });
  });

  test('[TGPRVS-BUS-U04] an expression that cannot be read is an error', () => {
    expect(preview.execute('0 9 * *', 'UTC')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-cron',
        message:
          'Use os cinco campos do cron: minuto, hora, dia do mês, mês e dia da semana (ex.: "0 9 * * 1-5").',
      },
    });
  });
});
