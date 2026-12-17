import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';
import { UsageService } from '../services/usage.service';
import { UsageHandler } from './usage.handler';
import { DiskRepository } from '../repositories/disk.repository';

describe('UsageHandler (validation)', () => {
  test('[MCUSG-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(
      await dispatch(new UsageHandler(new UsageService(new FixedMock(), new DiskRepository())), {
        every: 2,
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "every"' },
    });
  });
});
