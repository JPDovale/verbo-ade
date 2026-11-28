import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { CloseService } from '../services/close.service';
import { CloseHandler } from './close.handler';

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

describe('CloseHandler', () => {
  test('[CLOSE-BUS-U01] answers the tab closed', async () => {
    const browser = new ScriptedMock(STATE);
    expect(await new CloseHandler(new CloseService(browser)).handle({ tab: 'b1' })).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([['close', 'b1']]);
  });

  test('[CLOSE-BUS-U02] the error of the browser comes back as it is', async () => {
    const error = { code: 'no-tab', message: 'A aba b1 não existe.' };
    const browser = new ScriptedMock(STATE, undefined, error);
    expect(await new CloseHandler(new CloseService(browser)).handle({ tab: 'b1' })).toStrictEqual({
      ok: false,
      error,
    });
  });
});
