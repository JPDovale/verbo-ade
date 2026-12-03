import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { PreviewService } from '../services/preview.service';
import { PreviewHandler } from './preview.handler';

/** Uma quinta, às dez da manhã em UTC. */
const preview = new PreviewHandler(new PreviewService(new FixedMock('2026-12-03T10:00:00.000Z')));

/** Os próximos cinco dias úteis às nove, em UTC. */
const WEEKDAYS = [
  '2026-12-04T09:00:00.000Z',
  '2026-12-07T09:00:00.000Z',
  '2026-12-08T09:00:00.000Z',
  '2026-12-09T09:00:00.000Z',
  '2026-12-10T09:00:00.000Z',
];

describe('PreviewHandler', () => {
  test('[TGPRVH-BUS-U01] gives the next slots of the expression in the timezone', async () => {
    expect(await dispatch(preview, { cron: '0 9 * * mon-fri', timezone: 'UTC' })).toStrictEqual({
      ok: true,
      value: { next: WEEKDAYS },
    });
  });

  test('[TGPRVH-BUS-U02] an expression that never happens gives no slot', async () => {
    expect(await dispatch(preview, { cron: '0 0 31 4 *', timezone: 'UTC' })).toStrictEqual({
      ok: true,
      value: { next: [] },
    });
  });
});
