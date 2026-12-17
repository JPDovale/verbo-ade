import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { OverviewService } from '../services/overview.service';
import { OverviewHandler } from './overview.handler';
import { DetailsService } from '../services/details.service';

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
  focused: false,
};

const FAR: MachineState = {
  id: 'forja',
  name: 'Forja',
  local: false,
  address: 'ana@forja.local:2222',
  state: 'untrusted',
  error: 'Host key verification failed.',
  server: null,
  focused: true,
};

const USAGE = { cpu: 12.5, cores: 8, memory: { used: 4_000, total: 16_000 } };

function handler(fleet: Fleet): OverviewHandler {
  return new OverviewHandler(
    new OverviewService(
      fleet,
      new InstantMock(),
      new DetailsService(new Fleet(), new InstantMock()),
    ),
  );
}

describe('OverviewHandler', () => {
  test('[OVERVI-BUS-U01] answers the machines, the local first, with the state and the usage of each', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'local machine:usage': [ok(USAGE)] },
    });
    expect(await handler(fleet).handle()).toStrictEqual({
      ok: true,
      value: {
        machines: [
          { ...HERE, usage: USAGE },
          { ...FAR, usage: null },
        ],
      },
    });
  });

  test('[OVERVI-BUS-U02] the failure of the fleet comes back as it is', async () => {
    const fleet = new Fleet({ states: fail({ code: 'boom', message: 'b' }) });
    expect(await handler(fleet).handle()).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
  });
});
