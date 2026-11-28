import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { OpenService } from '../services/open.service';
import { OpenHandler } from './open.handler';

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

describe('OpenHandler', () => {
  test('[OPEN-BUS-U01] answers a tab of the person, at the address given', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await new OpenHandler(new OpenService(browser)).handle({ url: 'example.com' }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([['open', 'example.com']]);
  });

  test('[OPEN-BUS-U02] the error of the browser comes back as it is', async () => {
    const error = { code: 'no-tab', message: 'A aba b1 não existe.' };
    const browser = new ScriptedMock(STATE, undefined, error);
    expect(
      await new OpenHandler(new OpenService(browser)).handle({ url: 'example.com' }),
    ).toStrictEqual({
      ok: false,
      error,
    });
  });
});
