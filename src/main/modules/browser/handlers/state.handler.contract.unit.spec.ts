import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('StateHandler (contract)', () => {
  test('[STATE-CTR-U01] serves the state operation of the browser contract', () => {
    expect(new StateHandler(new StateService(new ScriptedMock(STATE))).contract).toBe(
      browserContract.state,
    );
  });

  test('[STATE-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(new StateHandler(new StateService(new ScriptedMock(STATE))), {}),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
  });
});
