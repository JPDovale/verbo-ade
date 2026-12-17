import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Tunnel } from '../../../shared/providers/tunnel/mocks/scripted.mock';
import { ProbeService } from '../services/probe.service';
import { ProbeHandler } from './probe.handler';

describe('ProbeHandler (validation)', () => {
  test('[PROBE-VAL-U01] a host that would be read as an option of the ssh never reaches the tunnel', async () => {
    const tunnel = new Tunnel();
    const handler = new ProbeHandler(new ProbeService(tunnel));
    expect(
      await dispatch(handler, { host: '-oProxyCommand=touch /tmp/x', user: null, port: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'host: Use o nome, o IP ou o apelido do ssh da máquina.',
      },
    });
    expect(tunnel.calls).toStrictEqual([]);
  });

  test('[PROBE-VAL-U02] a user with a space, or a port out of range, is refused', async () => {
    const tunnel = new Tunnel();
    const handler = new ProbeHandler(new ProbeService(tunnel));
    expect(
      await dispatch(handler, { host: 'forja.local', user: 'ana -p 1', port: 70_000 }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'user: Use o usuário do ssh, sem espaços.; port: Too big: expected number to be <=65535',
      },
    });
    expect(tunnel.calls).toStrictEqual([]);
  });
});
