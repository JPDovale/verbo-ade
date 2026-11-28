import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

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

describe('StateHandler', () => {
  test('[STATE-BUS-U01] answers the tabs, the active one and how much agents drove it', async () => {
    const browser = new ScriptedMock(STATE);
    expect(await new StateHandler(new StateService(browser)).handle({})).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([['state']]);
  });

  test('[STATE-BUS-U02] the error of the browser comes back as it is', async () => {
    const error = { code: 'no-tab', message: 'A aba b1 não existe.' };
    const browser = new ScriptedMock(STATE, undefined, error);
    expect(await new StateHandler(new StateService(browser)).handle({})).toStrictEqual({
      ok: false,
      error,
    });
  });
});
