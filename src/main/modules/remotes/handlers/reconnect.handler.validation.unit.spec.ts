import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ReconnectService } from '../services/reconnect.service';
import { ReconnectHandler } from './reconnect.handler';

describe('ReconnectHandler (validation)', () => {
  test('[RECONN-VAL-U01] refuses an input out of the contract, and tries no connection', async () => {
    const fleet = new Fleet();
    const handler = new ReconnectHandler(new ReconnectService(fleet));
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'machine: Invalid input: expected string, received undefined',
      },
    });
    expect(fleet.calls).toStrictEqual([]);
  });
});
