import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { RecordedMock } from '../../../shared/providers/services/mocks/recorded.mock';
import { InstallService } from './install.service';

const broken = { code: 'io', message: 'disco cheio' };
const command = { exec: '/opt/verbo/verbo', args: ['server.js'], env: { A: '1' } };

describe('InstallService', () => {
  test('[INSTAL-BUS-U01] installs the system service with the command that starts this server', () => {
    const services = new RecordedMock();
    const lifecycle = new FixedMock(undefined, {}, command);
    expect(new InstallService(services, lifecycle).execute()).toStrictEqual({
      ok: true,
      value: '/servico/verbo',
    });
    expect(services.installs).toStrictEqual([command]);
    expect(services.installed()).toStrictEqual({ ok: true, value: true });
  });

  test('[INSTAL-BUS-U02] without the command, installs nothing', () => {
    const services = new RecordedMock();
    const lifecycle = new FixedMock(undefined, { command: broken });
    expect(new InstallService(services, lifecycle).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(services.installs).toStrictEqual([]);
  });

  test('[INSTAL-BUS-U03] passes on a failure to install', () => {
    expect(new InstallService(new RecordedMock(broken), new FixedMock()).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
