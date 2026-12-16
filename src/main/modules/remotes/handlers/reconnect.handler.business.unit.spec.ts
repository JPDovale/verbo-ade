import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ReconnectService } from '../services/reconnect.service';
import { ReconnectHandler } from './reconnect.handler';

describe('ReconnectHandler', () => {
  test('[RECONN-BUS-U01] asks the fleet to try the machine again now, and answers which one', async () => {
    const fleet = new Fleet();
    const handler = new ReconnectHandler(new ReconnectService(fleet));
    expect(await handler.handle({ machine: 'forja' })).toStrictEqual({
      ok: true,
      value: { machine: 'forja' },
    });
    expect(fleet.calls).toStrictEqual([['reconnect', 'forja']]);
  });

  test('[RECONN-BUS-U02] the refusal of the fleet comes back as it is', async () => {
    const refused = fail({ code: 'not-found', message: 'A máquina sumida não existe.' });
    const handler = new ReconnectHandler(new ReconnectService(new Fleet({ reconnect: refused })));
    expect(await handler.handle({ machine: 'sumida' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não existe.' },
    });
  });
});
