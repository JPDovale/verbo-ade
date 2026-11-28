import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { OpenService } from './open.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('OpenService', () => {
  test('[OPEN0-BUS-U01] asks the browser for a new tab of the person at the address, or blank, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new OpenService(browser).execute('localhost:5173')).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([['open', 'localhost:5173']]);
  });

  test('[OPEN0-BUS-U02] without an address, a blank tab', () => {
    const browser = new ScriptedMock(STATE);
    expect(new OpenService(browser).execute()).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['open', undefined]]);
  });
});
