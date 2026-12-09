import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { PlaceService } from './place.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('PlaceService', () => {
  test('[PLAC1-BUS-U01] asks the browser for the page hidden when the window of the browser goes away, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new PlaceService(browser).execute(null, null)).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['place', null, null]]);
  });

  test('[PLAC1-BUS-U02] asks the browser for the given tab in the area of the window, not the active one', () => {
    const browser = new ScriptedMock(STATE);
    const area = { x: 1, y: 2, width: 3, height: 4 };
    expect(new PlaceService(browser).execute(area, 'b2')).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['place', area, 'b2']]);
  });
});
