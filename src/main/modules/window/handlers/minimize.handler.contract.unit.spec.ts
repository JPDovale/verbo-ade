import { describe, expect, test } from 'vitest';
import { windowContract } from '../../../../shared/contracts/window.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { MinimizeHandler } from './minimize.handler';

describe('MinimizeHandler (contract)', () => {
  test('[WNMINH-CTR-U01] serves the minimize operation of the window contract', () => {
    const handler = new MinimizeHandler(new ControlService(new RecordedMock()));
    expect(handler.contract).toBe(windowContract.minimize);
  });

  test('[WNMINH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new MinimizeHandler(new ControlService(new RecordedMock(true)));
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: { maximized: true } });
  });
});
