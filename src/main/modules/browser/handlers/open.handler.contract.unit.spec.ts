import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('OpenHandler (contract)', () => {
  test('[OPEN-CTR-U01] serves the open operation of the browser contract', () => {
    expect(new OpenHandler(new OpenService(new ScriptedMock(STATE))).contract).toBe(
      browserContract.open,
    );
  });

  test('[OPEN-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(
      await dispatch(new OpenHandler(new OpenService(new ScriptedMock(STATE))), {
        url: 'example.com',
      }),
    ).toStrictEqual({
      ok: true,
      value: STATE,
    });
  });
});
