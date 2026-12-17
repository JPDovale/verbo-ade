import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { ProbeService } from '../services/probe.service';
import { ProbeHandler } from './probe.handler';

describe('ProbeHandler (contract)', () => {
  test('[PROBE-CTR-U01] serves the probe operation of the remotes contract', () => {
    expect(new ProbeHandler(new ProbeService(new Tunnel())).contract).toBe(remotesContract.probe);
  });

  test('[PROBE-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new ProbeHandler(new ProbeService(new Tunnel()));
    expect(await dispatch(handler, { host: 'forja.local', user: null, port: null })).toStrictEqual({
      ok: true,
      value: {
        outcome: 'ready',
        detail: '',
        keys: [],
        changed: false,
        server: { id: 'srv-remote', name: 'remota', version: '1.0.0', build: 'b1' },
      },
    });
  });
});
