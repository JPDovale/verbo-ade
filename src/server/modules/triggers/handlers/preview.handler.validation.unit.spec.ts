import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { PreviewService } from '../services/preview.service';
import { PreviewHandler } from './preview.handler';

/** Uma quinta, às dez da manhã em UTC. */
const preview = new PreviewHandler(new PreviewService(new FixedMock('2026-12-03T10:00:00.000Z')));

describe('PreviewHandler (validation)', () => {
  test('[TGPRVH-VAL-U01] refuses an expression out of range', async () => {
    expect(await dispatch(preview, { cron: '0 9 32 * *', timezone: 'UTC' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'cron: O dia do mês "32" sai da faixa de 1 a 31.' },
    });
  });

  test('[TGPRVH-VAL-U02] refuses a timezone the system does not know', async () => {
    expect(await dispatch(preview, { cron: '0 9 * * *', timezone: 'Lua/Base' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'timezone: Use um fuso da IANA, como America/Sao_Paulo.',
      },
    });
  });
});
