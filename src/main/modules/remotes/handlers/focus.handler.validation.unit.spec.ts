import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { FocusService } from '../services/focus.service';
import { FocusHandler } from './focus.handler';

describe('FocusHandler (validation)', () => {
  test('[FOCUS-VAL-U01] refuses an input out of the contract, and the focus stays', async () => {
    const fleet = new Fleet();
    const handler = new FocusHandler(new FocusService(fleet));
    expect(await dispatch(handler, { machine: '' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'machine: Too small: expected string to have >=1 characters',
      },
    });
    expect(fleet.calls).toStrictEqual([]);
  });
});
