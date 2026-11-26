import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from '../services/control.service';
import { CloseHandler } from './close.handler';

describe('CloseHandler', () => {
  test('[WNCLOH-BUS-U01] closes the window through the service', async () => {
    const window = new RecordedMock(false);
    const handler = new CloseHandler(new ControlService(window));
    expect(await handler.handle({})).toStrictEqual({ ok: true, value: { maximized: false } });
    expect(window.calls).toStrictEqual(['close']);
  });

  test('[WNCLOH-BUS-U02] without an open window it answers the no-window failure', async () => {
    const handler = new CloseHandler(new ControlService(new RecordedMock(false, false)));
    expect(await handler.handle({})).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });

  test('[WNCLOH-BUS-U03] serves the window:close operation', () => {
    const handler = new CloseHandler(new ControlService(new RecordedMock()));
    expect(handler.contract.channel).toBe('window:close');
  });
});
