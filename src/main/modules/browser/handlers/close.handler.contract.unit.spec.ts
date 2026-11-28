import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('CloseHandler (contract)', () => {
  test('[CLOSE-CTR-U01] serves the close operation of the browser contract', () => {
    expect(new CloseHandler(new CloseService(new ScriptedMock(STATE))).contract).toBe(
      browserContract.close,
    );
  });

  test('[CLOSE-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(new CloseHandler(new CloseService(new ScriptedMock(STATE))), { tab: 'b1' }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
  });
});
