import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { OverviewService } from '../services/overview.service';
import { OverviewHandler } from './overview.handler';

const USAGE = { cpu: 12.5, cores: 8, memory: { used: 4_000, total: 16_000 } };

function handler(fleet: Fleet): OverviewHandler {
  return new OverviewHandler(new OverviewService(fleet, new InstantMock()));
}

describe('OverviewHandler (contract)', () => {
  test('[OVERVI-CTR-U01] serves the overview operation of the remotes contract', () => {
    expect(handler(new Fleet()).contract).toBe(remotesContract.overview);
  });

  test('[OVERVI-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const fleet = new Fleet({ replies: { 'local machine:usage': [ok(USAGE)] } });
    expect(await dispatch(handler(fleet), {})).toStrictEqual({
      ok: true,
      value: {
        machines: [
          {
            id: 'local',
            name: 'aqui',
            local: true,
            address: null,
            state: 'connected',
            error: null,
            server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
            usage: USAGE,
            focused: true,
          },
        ],
      },
    });
  });
});
