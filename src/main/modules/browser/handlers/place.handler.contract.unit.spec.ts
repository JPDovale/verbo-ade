import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('PlaceHandler (contract)', () => {
  test('[PLAC0-CTR-U01] serves the place operation of the browser contract', () => {
    expect(new PlaceHandler(new PlaceService(new ScriptedMock(STATE))).contract).toBe(
      browserContract.place,
    );
  });

  test('[PLAC0-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(new PlaceHandler(new PlaceService(new ScriptedMock(STATE))), {
        bounds: { x: 393, y: 156, width: 798, height: 603 },
        tab: 'b1',
      }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
  });
});
