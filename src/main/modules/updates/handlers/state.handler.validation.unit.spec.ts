import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

describe('StateHandler (updates, validation)', () => {
  test('[UPSTAH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const updates = new ScriptedMock();
    const handler = new StateHandler(new StateService(updates));
    expect(await dispatch(handler, { force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(updates.calls).toStrictEqual([]);
  });

  test('[UPSTAH-VAL-U02] refuses a missing input', async () => {
    const updates = new ScriptedMock();
    const handler = new StateHandler(new StateService(updates));
    expect(await dispatch(handler, null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
    expect(updates.calls).toStrictEqual([]);
  });
});
