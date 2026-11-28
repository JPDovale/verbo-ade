import { describe, expect, test } from 'vitest';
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

describe('GoHandler', () => {
  test('[GO-BUS-U01] answers the tab taken back in its history', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await new GoHandler(new GoService(browser)).handle({ tab: 'b1', to: 'back' }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([['go', 'b1', 'back']]);
  });

  test('[GO-BUS-U02] the error of the browser comes back as it is', async () => {
    const error = { code: 'no-tab', message: 'A aba b1 não existe.' };
    const browser = new ScriptedMock(STATE, undefined, error);
    expect(
      await new GoHandler(new GoService(browser)).handle({ tab: 'b1', to: 'back' }),
    ).toStrictEqual({
      ok: false,
      error,
    });
  });
});
