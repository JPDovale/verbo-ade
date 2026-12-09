import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { RecordedMock } from '../../../shared/providers/services/mocks/recorded.mock';
import { RefreshService } from './refresh.service';

const broken = { code: 'io', message: 'disco cheio' };
const command = { exec: '/opt/verbo/verbo', args: ['server.js'], env: { A: '1' } };

describe('RefreshService', () => {
  test('[REFRES-BUS-U01] refreshes the installed service with the command that starts this server', () => {
    const services = new RecordedMock();
    services.install(command);
    const lifecycle = new FixedMock(undefined, {}, command);
    expect(new RefreshService(services, lifecycle).execute()).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(services.refreshes).toStrictEqual([command]);
  });

  test('[REFRES-BUS-U02] without the command, refreshes nothing', () => {
    const services = new RecordedMock();
    const lifecycle = new FixedMock(undefined, { command: broken });
    expect(new RefreshService(services, lifecycle).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(services.refreshes).toStrictEqual([]);
  });

  test('[REFRES-BUS-U03] passes on a failure to refresh', () => {
    expect(new RefreshService(new RecordedMock(broken), new FixedMock()).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
