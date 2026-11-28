import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('GoHandler (contract)', () => {
  test('[GO-CTR-U01] serves the go operation of the browser contract', () => {
    expect(new GoHandler(new GoService(new ScriptedMock(STATE))).contract).toBe(browserContract.go);
  });

  test('[GO-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(new GoHandler(new GoService(new ScriptedMock(STATE))), {
        tab: 'b1',
        to: 'back',
      }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
  });
});
