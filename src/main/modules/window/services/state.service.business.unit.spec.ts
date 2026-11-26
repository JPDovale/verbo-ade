import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { StateService } from './state.service';

describe('StateService', () => {
  test('[WNSTAS-BUS-U01] answers whether the window is maximized, without acting on it', () => {
    const window = new RecordedMock(true);
    expect(new StateService(window).execute()).toStrictEqual({
      ok: true,
      value: { maximized: true },
    });
    expect(window.calls).toStrictEqual(['state']);
  });

  test('[WNSTAS-BUS-U02] answers a restored window as not maximized', () => {
    expect(new StateService(new RecordedMock(false)).execute()).toStrictEqual({
      ok: true,
      value: { maximized: false },
    });
  });

  test('[WNSTAS-BUS-U03] without an open window it fails with no-window', () => {
    expect(new StateService(new RecordedMock(false, false)).execute()).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });
});
