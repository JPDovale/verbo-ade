import { describe, expect, test } from 'vitest';
import { triggersContract } from '../../../../shared/contracts/triggers.contract';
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

describe('PreviewHandler (contract)', () => {
  test('[TGPRVH-CTR-U01] serves the preview operation of the triggers contract', () => {
    expect(preview.contract).toBe(triggersContract.preview);
  });

  test('[TGPRVH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(preview, { cron: '0 9 * * 1-5', timezone: 'UTC' })).toStrictEqual({
      ok: true,
      value: { next: WEEKDAYS },
    });
  });
});
