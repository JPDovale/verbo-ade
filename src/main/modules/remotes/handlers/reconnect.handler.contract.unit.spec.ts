import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ReconnectService } from '../services/reconnect.service';
import { ReconnectHandler } from './reconnect.handler';

describe('ReconnectHandler (contract)', () => {
  test('[RECONN-CTR-U01] serves the reconnect operation of the remotes contract', () => {
    expect(new ReconnectHandler(new ReconnectService(new Fleet())).contract).toBe(
      remotesContract.reconnect,
    );
  });

  test('[RECONN-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new ReconnectHandler(new ReconnectService(new Fleet()));
    expect(await dispatch(handler, { machine: 'forja' })).toStrictEqual({
      ok: true,
      value: { machine: 'forja' },
    });
  });
});
