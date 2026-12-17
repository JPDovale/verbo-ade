import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { FocusService } from '../services/focus.service';
import { FocusHandler } from './focus.handler';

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

describe('FocusHandler', () => {
  test('[FOCUS-BUS-U01] puts the machine in focus and answers which one', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    const handler = new FocusHandler(new FocusService(fleet));
    expect(await handler.handle({ machine: 'forja' })).toStrictEqual({
      ok: true,
      value: { machine: 'forja' },
    });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'forja' });
    expect(await handler.handle({ machine: 'local' })).toStrictEqual({
      ok: true,
      value: { machine: 'local' },
    });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
  });

  test('[FOCUS-BUS-U02] a machine that is not in the fleet is not-found, and the focus stays', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]) });
    const handler = new FocusHandler(new FocusService(fleet));
    expect(await handler.handle({ machine: 'sumida' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não existe.' },
    });
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
  });
});
