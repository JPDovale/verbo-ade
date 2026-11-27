import { describe, expect, test } from 'vitest';
import { hostContract } from '../../../../shared/contracts/host.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { RestartService } from '../services/restart.service';
import { RestartHandler } from './restart.handler';

function handler(): RestartHandler {
  return new RestartHandler(new RestartService(new TurnsRepository(), new FixedMock()));
}

describe('RestartHandler (contract)', () => {
  test('[RESTAR-CTR-U01] serves the restart operation of the host contract', () => {
    expect(handler().contract).toBe(hostContract.restart);
  });

  test('[RESTAR-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({ ok: true, value: { restarting: true } });
  });
});
