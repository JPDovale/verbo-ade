import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { ControlService } from './control.service';

const NO_WINDOW = { ok: false, error: { code: 'no-window', message: 'Não há janela aberta.' } };

describe('ControlService', () => {
  test('[WNCTLS-BUS-U01] minimize minimizes the window and answers its state', () => {
    const window = new RecordedMock(true);
    expect(new ControlService(window).execute('minimize')).toStrictEqual({
      ok: true,
      value: { maximized: true },
    });
    expect(window.calls).toStrictEqual(['minimize']);
  });

  test('[WNCTLS-BUS-U02] maximize toggles between maximized and restored', () => {
    const window = new RecordedMock(false);
    const service = new ControlService(window);
    expect([service.execute('maximize'), service.execute('maximize')]).toStrictEqual([
      { ok: true, value: { maximized: true } },
      { ok: true, value: { maximized: false } },
    ]);
    expect(window.calls).toStrictEqual(['toggleMaximize', 'toggleMaximize']);
  });

  test('[WNCTLS-BUS-U03] close closes the window and answers its state', () => {
    const window = new RecordedMock(false);
    expect(new ControlService(window).execute('close')).toStrictEqual({
      ok: true,
      value: { maximized: false },
    });
    expect(window.calls).toStrictEqual(['close']);
  });

  test('[WNCTLS-BUS-U04] without an open window every action fails with no-window', () => {
    const window = new RecordedMock(false, false);
    const service = new ControlService(window);
    expect([
      service.execute('minimize'),
      service.execute('maximize'),
      service.execute('close'),
    ]).toStrictEqual([NO_WINDOW, NO_WINDOW, NO_WINDOW]);
    expect(window.calls).toStrictEqual([]);
  });
});
