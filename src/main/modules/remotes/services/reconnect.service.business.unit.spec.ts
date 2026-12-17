import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ReconnectService } from './reconnect.service';

describe('ReconnectService', () => {
  test('[RECO1-BUS-U01] asks the fleet to try the machine again now, and answers which one', () => {
    const fleet = new Fleet();
    expect(new ReconnectService(fleet).execute('forja')).toStrictEqual({
      ok: true,
      value: { machine: 'forja' },
    });
    expect(fleet.calls).toStrictEqual([['reconnect', 'forja']]);
  });

  test('[RECO1-BUS-U02] the refusal of the fleet comes back as it is', () => {
    const refused = fail({ code: 'unavailable', message: 'A local volta sozinha.' });
    expect(new ReconnectService(new Fleet({ reconnect: refused })).execute('local')).toStrictEqual({
      ok: false,
      error: { code: 'unavailable', message: 'A local volta sozinha.' },
    });
  });
});
