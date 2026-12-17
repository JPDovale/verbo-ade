import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { RemoteProbe } from '../../../../shared/schemas/remote.schema';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { ProbeService } from '../services/probe.service';
import { ProbeHandler } from './probe.handler';

const ADDRESS = { host: 'forja.local', user: 'ana', port: 2222 };

const UNTRUSTED: RemoteProbe = {
  outcome: 'untrusted',
  detail: 'Host key verification failed.',
  keys: [
    { type: 'ssh-ed25519', fingerprint: 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU' },
  ],
  changed: false,
  server: null,
};

describe('ProbeHandler', () => {
  test('[PROBE-BUS-U01] tests the address through the tunnel and answers what is missing', async () => {
    const tunnel = new Tunnel({ probe: ok(UNTRUSTED) });
    expect(await new ProbeHandler(new ProbeService(tunnel)).handle(ADDRESS)).toStrictEqual({
      ok: true,
      value: UNTRUSTED,
    });
    expect(tunnel.calls).toStrictEqual([['probe', ADDRESS]]);
  });

  test('[PROBE-BUS-U02] the failure of the tunnel comes back as it is', async () => {
    const tunnel = new Tunnel({ probe: fail({ code: 'unavailable', message: 'sem ssh' }) });
    expect(await new ProbeHandler(new ProbeService(tunnel)).handle(ADDRESS)).toStrictEqual({
      ok: false,
      error: { code: 'unavailable', message: 'sem ssh' },
    });
  });
});
