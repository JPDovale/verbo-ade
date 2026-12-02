import { describe, expect, test } from 'vitest';
import { updatesContract } from '../../../../shared/contracts/updates.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

const FOUND = {
  status: 'downloading',
  current: '1.0.0',
  version: '1.1.0',
  progress: 37.5,
  detail: null,
} as const;

const handler = new StateHandler(new StateService(new ScriptedMock({ state: ok(FOUND) })));

describe('StateHandler (updates, contract)', () => {
  test('[UPSTAH-CTR-U01] serves the state operation of the updates contract', () => {
    expect(handler.contract).toBe(updatesContract.state);
  });

  test('[UPSTAH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: FOUND });
  });
});
