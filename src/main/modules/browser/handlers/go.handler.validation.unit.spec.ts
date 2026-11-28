import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { GoService } from '../services/go.service';
import { GoHandler } from './go.handler';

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

describe('GoHandler (validation)', () => {
  test('[GO-VAL-U01] refuses an input out of the contract, and asks nothing of the browser', async () => {
    const browser = new ScriptedMock(STATE);
    expect(await dispatch(new GoHandler(new GoService(browser)), { tab: 'b1' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'to: Invalid input' },
    });
    expect(browser.calls).toStrictEqual([]);
  });
});
