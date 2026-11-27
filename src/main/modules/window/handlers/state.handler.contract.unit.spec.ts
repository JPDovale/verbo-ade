import { describe, expect, test } from 'vitest';
import { windowContract } from '../../../../shared/contracts/window.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

describe('StateHandler (contract)', () => {
  test('[WNSTAH-CTR-U01] serves the state operation of the window contract', () => {
    const handler = new StateHandler(new StateService(new RecordedMock()));
    expect(handler.contract).toBe(windowContract.state);
  });

  test('[WNSTAH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new StateHandler(new StateService(new RecordedMock(true)));
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: { maximized: true } });
  });
});
