import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { TurnsRepository } from '../repositories/turns.repository';
import { ActivityService } from '../services/activity.service';
import { ActivityHandler } from './activity.handler';

describe('ActivityHandler (validation)', () => {
  test('[CHACTH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const handler = new ActivityHandler(new ActivityService(new TurnsRepository()));
    expect(await dispatch(handler, { id: 'c1' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "id"' },
    });
  });
});
