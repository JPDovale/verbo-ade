import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { AlignService } from '../services/align.service';
import { AlignHandler } from './align.handler';

const FORJA: MachineState = {
  id: 'forja',
  name: 'Forja',
  local: false,
  address: 'forja',
  state: 'connected',
  error: null,
  server: { id: 'srv', name: 'forja', version: '0.9.0', build: 'b' },
  focused: false,
};

const DOWNLOADING = {
  version: '1.0.0',
  phase: 'downloading',
  received: null,
  total: null,
  error: null,
};

describe('AlignHandler', () => {
  test('[ALIGN-BUS-U01] asks the server of the remote again for the version of the interface, and answers which one', async () => {
    const fleet = new Fleet({
      states: ok([FORJA]),
      replies: { 'forja host:upgrade': [ok(DOWNLOADING)] },
    });
    const handler = new AlignHandler(new AlignService(fleet, new InstantMock()));
    expect(await handler.handle({ machine: 'forja' })).toStrictEqual(ok({ machine: 'forja' }));
    expect(fleet.calls).toStrictEqual([['call', 'forja', 'host:upgrade', { version: '1.0.0' }]]);
  });

  test('[ALIGN-BUS-U02] a remote out of the fleet is not-found', async () => {
    const fleet = new Fleet({ states: ok([FORJA]) });
    const handler = new AlignHandler(new AlignService(fleet, new InstantMock()));
    expect(await handler.handle({ machine: 'sumida' })).toStrictEqual(
      fail({ code: 'not-found', message: 'A máquina sumida não está nesta interface.' }),
    );
    expect(fleet.calls).toStrictEqual([]);
  });
});
