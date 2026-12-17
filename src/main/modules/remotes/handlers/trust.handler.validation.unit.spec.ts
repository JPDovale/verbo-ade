import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { TrustService } from '../services/trust.service';
import { TrustHandler } from './trust.handler';

const ADDRESS = { host: 'forja.local', user: null, port: null };

describe('TrustHandler (validation)', () => {
  test('[TRUST-VAL-U01] a text that is not a fingerprint (a line of known_hosts) never reaches the tunnel', async () => {
    const tunnel = new Tunnel();
    const handler = new TrustHandler(new TrustService(tunnel));
    expect(
      await dispatch(handler, {
        ...ADDRESS,
        fingerprints: [
          '* ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl',
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'fingerprints.0: Use a impressão digital SHA256 da chave.',
      },
    });
    expect(tunnel.calls).toStrictEqual([]);
  });

  test('[TRUST-VAL-U02] trusting needs at least one fingerprint, and a host the ssh would not read as an option', async () => {
    const tunnel = new Tunnel();
    const handler = new TrustHandler(new TrustService(tunnel));
    expect(await dispatch(handler, { ...ADDRESS, fingerprints: [] })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'fingerprints: Too small: expected array to have >=1 items',
      },
    });
    expect(
      await dispatch(handler, {
        host: '-F/tmp/config',
        user: null,
        port: null,
        fingerprints: ['SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU'],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'host: Use o nome, o IP ou o apelido do ssh da máquina.',
      },
    });
    expect(tunnel.calls).toStrictEqual([]);
  });
});
