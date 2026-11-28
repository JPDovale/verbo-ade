import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { StateService } from './state.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('StateService', () => {
  test('[STAT2-BUS-U01] asks the browser for the tabs as the browser has them, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new StateService(browser).execute()).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['state']]);
  });
});
