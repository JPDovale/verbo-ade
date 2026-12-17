import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { TrustService } from '../services/trust.service';
import { TrustHandler } from './trust.handler';

const PRINT = 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU';

describe('TrustHandler (contract)', () => {
  test('[TRUST-CTR-U01] serves the trust operation of the remotes contract', () => {
    expect(new TrustHandler(new TrustService(new Tunnel())).contract).toBe(remotesContract.trust);
  });

  test('[TRUST-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const handler = new TrustHandler(new TrustService(new Tunnel()));
    expect(
      await dispatch(handler, {
        host: 'forja.local',
        user: null,
        port: null,
        fingerprints: [PRINT],
      }),
    ).toStrictEqual({ ok: true, value: { trusted: true } });
  });
});
