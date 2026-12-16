import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { FocusService } from '../services/focus.service';
import { FocusHandler } from './focus.handler';

describe('FocusHandler (contract)', () => {
  test('[FOCUS-CTR-U01] serves the focus operation of the remotes contract', () => {
    expect(new FocusHandler(new FocusService(new Fleet())).contract).toBe(remotesContract.focus);
  });

  test('[FOCUS-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new FocusHandler(new FocusService(new Fleet()));
    expect(await dispatch(handler, { machine: 'local' })).toStrictEqual({
      ok: true,
      value: { machine: 'local' },
    });
  });
});
