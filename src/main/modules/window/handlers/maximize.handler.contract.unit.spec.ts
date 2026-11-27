import { describe, expect, test } from 'vitest';
import { windowContract } from '../../../../shared/contracts/window.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { MaximizeHandler } from './maximize.handler';

describe('MaximizeHandler (contract)', () => {
  test('[WNMAXH-CTR-U01] serves the maximize operation of the window contract', () => {
    const handler = new MaximizeHandler(new ControlService(new RecordedMock()));
    expect(handler.contract).toBe(windowContract.maximize);
  });

  test('[WNMAXH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new MaximizeHandler(new ControlService(new RecordedMock(false)));
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: { maximized: true } });
  });
});
