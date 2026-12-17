import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ProjectsService } from '../services/projects.service';
import { ProjectsHandler } from './projects.handler';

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
const LISTED = { projects: [{ path: '/srv/loja', name: 'loja', person: null }], invalid: [] };

describe('ProjectsHandler', () => {
  test('[PROJEC-BUS-U01] answers the projects open on the machine given, without moving the focus', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'forja projects:list': [ok(LISTED)] },
    });
    const handler = new ProjectsHandler(new ProjectsService(fleet));
    expect(await handler.handle({ machine: 'forja' })).toStrictEqual({ ok: true, value: LISTED });
    expect(fleet.calls).toStrictEqual([['call', 'forja', 'projects:list', {}]]);
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
  });

  test('[PROJEC-BUS-U02] a machine out of the air is server-offline', async () => {
    const down: MachineState = { ...FAR, state: 'offline', error: 'Connection refused' };
    const handler = new ProjectsHandler(
      new ProjectsService(new Fleet({ states: ok([HERE, down]) })),
    );
    expect(await handler.handle({ machine: 'forja' })).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A máquina Forja está fora do ar.' },
    });
  });
});
