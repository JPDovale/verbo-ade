import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/services/mocks/recorded.mock';
import { UninstallService } from './uninstall.service';

describe('UninstallService', () => {
  test('[UNINST-BUS-U01] takes the system service off', () => {
    const services = new RecordedMock();
    services.install({ exec: '/usr/bin/node', args: [], env: {} });
    expect(new UninstallService(services).execute()).toStrictEqual({
      ok: true,
      value: '/servico/verbo',
    });
    expect(services.uninstalls).toBe(1);
    expect(services.installed()).toStrictEqual({ ok: true, value: false });
  });

  test('[UNINST-BUS-U02] passes on a failure to take it off', () => {
    const broken = { code: 'io', message: 'sem permissão' };
    expect(new UninstallService(new RecordedMock(broken)).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
