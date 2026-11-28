import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { PlaceService } from './place.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('PlaceService', () => {
  test('[PLAC1-BUS-U01] asks the browser for the page hidden when the window of the browser goes away, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new PlaceService(browser).execute(null)).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['place', null]]);
  });
});
