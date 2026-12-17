import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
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
  server: { id: 'srv', name: 'forja', version: '1.0.0', build: 'b' },
  focused: false,
};

describe('AlignHandler (contract)', () => {
  test('[ALIGN-CTR-U01] serves the align operation of the remotes contract', () => {
    expect(new AlignHandler(new AlignService(new Fleet(), new InstantMock())).contract).toBe(
      remotesContract.align,
    );
  });

  test('[ALIGN-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const fleet = new Fleet({ states: ok([FORJA]) });
    const handler = new AlignHandler(new AlignService(fleet, new InstantMock()));
    expect(await dispatch(handler, { machine: 'forja' })).toStrictEqual(ok({ machine: 'forja' }));
  });
});
