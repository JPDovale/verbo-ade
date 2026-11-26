import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { MinimizeHandler } from './minimize.handler';

describe('MinimizeHandler', () => {
  test('[WNMINH-BUS-U01] minimizes the window through the service', async () => {
    const window = new RecordedMock(true);
    const handler = new MinimizeHandler(new ControlService(window));
    expect(await handler.handle({})).toStrictEqual({ ok: true, value: { maximized: true } });
    expect(window.calls).toStrictEqual(['minimize']);
  });

  test('[WNMINH-BUS-U02] without an open window it answers the no-window failure', async () => {
    const handler = new MinimizeHandler(new ControlService(new RecordedMock(false, false)));
    expect(await handler.handle({})).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });

  test('[WNMINH-BUS-U03] serves the window:minimize operation', () => {
    const handler = new MinimizeHandler(new ControlService(new RecordedMock()));
    expect(handler.contract.channel).toBe('window:minimize');
  });
});
