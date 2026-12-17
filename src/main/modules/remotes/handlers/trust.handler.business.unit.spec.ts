import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { TrustService } from '../services/trust.service';
import { TrustHandler } from './trust.handler';

const PRINT = 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU';
const INPUT = { host: 'forja.local', user: 'ana', port: 2222, fingerprints: [PRINT] };

describe('TrustHandler', () => {
  test('[TRUST-BUS-U01] hands the tunnel the address and the fingerprints the person checked', async () => {
    const tunnel = new Tunnel();
    expect(await new TrustHandler(new TrustService(tunnel)).handle(INPUT)).toStrictEqual({
      ok: true,
      value: { trusted: true },
    });
    expect(tunnel.calls).toStrictEqual([
      ['trust', { host: 'forja.local', user: 'ana', port: 2222 }, [PRINT]],
    ]);
  });

  test('[TRUST-BUS-U02] keys that do not match come back as not trusted, and a failure as it is', async () => {
    const other = new Tunnel({ trust: ok({ trusted: false }) });
    expect(await new TrustHandler(new TrustService(other)).handle(INPUT)).toStrictEqual({
      ok: true,
      value: { trusted: false },
    });
    const changed = new Tunnel({ trust: fail({ code: 'host-key-changed', message: 'mudou' }) });
    expect(await new TrustHandler(new TrustService(changed)).handle(INPUT)).toStrictEqual({
      ok: false,
      error: { code: 'host-key-changed', message: 'mudou' },
    });
  });
});
