import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { GoService } from './go.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('GoService', () => {
  test('[GO0-BUS-U01] asks the browser for the tab reloaded, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new GoService(browser).execute('b1', 'reload')).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([['go', 'b1', 'reload']]);
  });
});
