import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { CloseService } from './close.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('CloseService', () => {
  test('[CLOS0-BUS-U01] asks the browser for the tab closed, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new CloseService(browser).execute('b1')).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['close', 'b1']]);
  });
});
