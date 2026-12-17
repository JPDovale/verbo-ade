import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { TrustService } from './trust.service';

const ADDRESS = { host: 'forja.local', user: null, port: null };
const PRINTS = ['SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU'];

describe('TrustService', () => {
  test('[TRUS0-BUS-U01] asks the tunnel to keep the keys the person checked', async () => {
    const tunnel = new Tunnel();
    expect(await new TrustService(tunnel).execute(ADDRESS, PRINTS)).toStrictEqual({
      ok: true,
      value: { trusted: true },
    });
    expect(tunnel.calls).toStrictEqual([['trust', ADDRESS, PRINTS]]);
  });

  test('[TRUS0-BUS-U02] keys that do not match are not trusted', async () => {
    const tunnel = new Tunnel({ trust: ok({ trusted: false }) });
    expect(await new TrustService(tunnel).execute(ADDRESS, PRINTS)).toStrictEqual({
      ok: true,
      value: { trusted: false },
    });
  });

  test('[TRUS0-BUS-U03] the failure of the tunnel comes back as it is', async () => {
    const tunnel = new Tunnel({ trust: fail({ code: 'host-key-changed', message: 'mudou' }) });
    expect(await new TrustService(tunnel).execute(ADDRESS, PRINTS)).toStrictEqual({
      ok: false,
      error: { code: 'host-key-changed', message: 'mudou' },
    });
  });
});
