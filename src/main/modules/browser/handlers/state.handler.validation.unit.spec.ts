import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

const STATE: BrowserState = {
  tabs: [
    {
      id: 'b1',
      url: 'https://example.com/',
      title: 'Example Domain',
      loading: false,
      back: true,
      forward: false,
      owner: { chat: 'loja', title: 'Conferir a loja' },
    },
  ],
  active: 'b1',
  driven: 2,
};

describe('StateHandler (validation)', () => {
  test('[STATE-VAL-U01] refuses an input out of the contract, and asks nothing of the browser', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await dispatch(new StateHandler(new StateService(browser)), { tab: 'b1' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "tab"' },
    });
    expect(browser.calls).toStrictEqual([]);
  });
});
