import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { SelectService } from './select.service';

const STATE: BrowserState = { tabs: [], active: null, driven: 0 };

describe('SelectService', () => {
  test('[SELE2-BUS-U01] asks the browser for the tab put on show, and answers how it is', () => {
    const browser = new ScriptedMock(STATE);
    expect(new SelectService(browser).execute('b1')).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([['select', 'b1']]);
  });
});
