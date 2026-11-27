import { describe, expect, test } from 'vitest';
import { windowContract } from '../../../../shared/contracts/window.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { CloseHandler } from './close.handler';

describe('CloseHandler (contract)', () => {
  test('[WNCLOH-CTR-U01] serves the close operation of the window contract', () => {
    const handler = new CloseHandler(new ControlService(new RecordedMock()));
    expect(handler.contract).toBe(windowContract.close);
  });

  test('[WNCLOH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new CloseHandler(new ControlService(new RecordedMock(false)));
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: { maximized: false } });
  });
});
