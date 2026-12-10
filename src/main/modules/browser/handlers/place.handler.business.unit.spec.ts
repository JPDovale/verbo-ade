import { describe, expect, test } from 'vitest';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import { ScriptedMock } from '../../../shared/providers/browser/mocks/scripted.mock';
import { PlaceService } from '../services/place.service';
import { PlaceHandler } from './place.handler';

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

describe('PlaceHandler', () => {
  test('[PLAC0-BUS-U01] answers the given tab placed where the window of the browser is', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await new PlaceHandler(new PlaceService(browser)).handle({
        bounds: { x: 393, y: 156, width: 798, height: 603 },
        tab: 'b1',
      }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
    expect(browser.calls).toStrictEqual([
      ['place', { x: 393, y: 156, width: 798, height: 603 }, 'b1'],
    ]);
  });

  test('[PLAC0-BUS-U03] with no tab of the context, asks the browser to show none', async () => {
    const browser = new ScriptedMock(STATE);
    expect(
      await new PlaceHandler(new PlaceService(browser)).handle({
        bounds: { x: 393, y: 156, width: 798, height: 603 },
        tab: null,
      }),
    ).toStrictEqual({ ok: true, value: STATE });
    expect(browser.calls).toStrictEqual([
      ['place', { x: 393, y: 156, width: 798, height: 603 }, null],
    ]);
  });

  test('[PLAC0-BUS-U02] the error of the browser comes back as it is', async () => {
    const error = { code: 'no-tab', message: 'A aba b1 não existe.' };
    const browser = new ScriptedMock(STATE, undefined, error);
    expect(
      await new PlaceHandler(new PlaceService(browser)).handle({
        bounds: { x: 393, y: 156, width: 798, height: 603 },
        tab: 'b1',
      }),
    ).toStrictEqual({
      ok: false,
      error,
    });
  });
});
