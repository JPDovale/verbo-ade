import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { PlaceService } from '../services/place.service';
import { PlaceHandler } from './place.handler';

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

describe('PlaceHandler (validation)', () => {
  test('[PLAC0-VAL-U01] refuses an input out of the contract, and asks nothing of the browser', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await dispatch(new PlaceHandler(new PlaceService(browser)), {
        bounds: { x: 1, y: 2, height: 3 },
        tab: 'b1',
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'bounds.width: Invalid input: expected number, received undefined',
      },
    });
    expect(browser.calls).toStrictEqual([]);
  });

  test('[PLAC0-VAL-U02] refuses an input with no tab (the area shows the tab of a context, never the active one)', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await dispatch(new PlaceHandler(new PlaceService(browser)), {
        bounds: { x: 1, y: 2, width: 3, height: 4 },
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'tab: Invalid input: expected string, received undefined',
      },
    });
    expect(browser.calls).toStrictEqual([]);
  });
});
