import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { MaximizeHandler } from './maximize.handler';

describe('MaximizeHandler', () => {
  test('[WNMAXH-BUS-U01] maximizes a restored window through the service', async () => {
    const window = new RecordedMock(false);
    const handler = new MaximizeHandler(new ControlService(window));
    expect(await handler.handle({})).toStrictEqual({ ok: true, value: { maximized: true } });
    expect(window.calls).toStrictEqual(['toggleMaximize']);
  });

  test('[WNMAXH-BUS-U02] without an open window it answers the no-window failure', async () => {
    const handler = new MaximizeHandler(new ControlService(new RecordedMock(false, false)));
    expect(await handler.handle({})).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });

  test('[WNMAXH-BUS-U03] serves the window:maximize operation', () => {
    const handler = new MaximizeHandler(new ControlService(new RecordedMock()));
    expect(handler.contract.channel).toBe('window:maximize');
  });
});
