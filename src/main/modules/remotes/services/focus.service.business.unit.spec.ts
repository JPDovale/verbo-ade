import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { FocusService } from './focus.service';

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: null,
  focused: true,
};

const FAR: MachineState = { ...HERE, id: 'forja', name: 'Forja', local: false, focused: false };

describe('FocusService', () => {
  test('[FOCU0-BUS-U01] puts the machine in focus in the fleet and answers which one', () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    expect(new FocusService(fleet).execute('forja')).toStrictEqual({
      ok: true,
      value: { machine: 'forja' },
    });
    expect(fleet.calls).toStrictEqual([['focus', 'forja']]);
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'forja' });
  });

  test('[FOCU0-BUS-U02] a machine that is not in the fleet is not-found, and the focus stays', () => {
    const fleet = new Fleet({ states: ok([HERE]) });
    expect(new FocusService(fleet).execute('sumida')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não existe.' },
    });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
  });
});
