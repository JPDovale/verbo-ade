import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

describe('StateHandler', () => {
  test('[WNSTAH-BUS-U01] answers whether the window is maximized', async () => {
    const window = new RecordedMock(true);
    const handler = new StateHandler(new StateService(window));
    expect(await handler.handle({})).toStrictEqual({ ok: true, value: { maximized: true } });
    expect(window.calls).toStrictEqual(['state']);
  });

  test('[WNSTAH-BUS-U02] without an open window it answers the no-window failure', async () => {
    const handler = new StateHandler(new StateService(new RecordedMock(false, false)));
    expect(await handler.handle({})).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });

  test('[WNSTAH-BUS-U03] serves the window:state operation', () => {
    const handler = new StateHandler(new StateService(new RecordedMock()));
    expect(handler.contract.channel).toBe('window:state');
  });
});
