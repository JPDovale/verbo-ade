import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { CloseService } from '../services/close.service';
import { CloseHandler } from './close.handler';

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

describe('CloseHandler (validation)', () => {
  test('[CLOSE-VAL-U01] refuses an input out of the contract, and asks nothing of the browser', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await dispatch(new CloseHandler(new CloseService(browser)), { tab: 'aba' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'tab: O id de uma aba (b1, b2…).' },
    });
    expect(browser.calls).toStrictEqual([]);
  });
});
