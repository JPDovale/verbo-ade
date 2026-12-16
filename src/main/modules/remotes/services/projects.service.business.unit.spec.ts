import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ProjectsService } from './projects.service';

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

const PROJECT = { path: '/srv/loja', name: 'loja', person: null };

const LISTED = { projects: [PROJECT], invalid: [] };

describe('ProjectsService', () => {
  test('[PROJ0-BUS-U01] asks the machine for its projects, without moving the focus', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'forja projects:list': [ok(LISTED)] },
    });
    expect(await new ProjectsService(fleet).execute('forja')).toStrictEqual({
      ok: true,
      value: LISTED,
    });
    expect(fleet.calls).toStrictEqual([['call', 'forja', 'projects:list', {}]]);
    expect(fleet.focused()).toStrictEqual({ ok: true, value: 'local' });
  });

  test('[PROJ0-BUS-U02] a machine out of the air is server-offline at once, without a call', async () => {
    const down: MachineState = { ...FAR, state: 'unauthorized', error: 'Permission denied' };
    const fleet = new Fleet({ states: ok([HERE, down]) });
    expect(await new ProjectsService(fleet).execute('forja')).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A máquina Forja está fora do ar.' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[PROJ0-BUS-U03] a machine still connecting is asked: the call waits for the connection', async () => {
    const arriving: MachineState = { ...FAR, state: 'connecting' };
    const fleet = new Fleet({
      states: ok([HERE, arriving]),
      replies: { 'forja projects:list': [ok(LISTED)] },
    });
    expect(await new ProjectsService(fleet).execute('forja')).toStrictEqual({
      ok: true,
      value: LISTED,
    });
  });

  test('[PROJ0-BUS-U04] a machine that is not in the fleet is not-found', async () => {
    const fleet = new Fleet({ states: ok([HERE]) });
    expect(await new ProjectsService(fleet).execute('sumida')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'A máquina sumida não está ligada a esta interface.' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });

  test('[PROJ0-BUS-U05] the failure of the call comes back as it is', async () => {
    const dropped = fail({ code: 'server-offline', message: 'A conexão com o servidor caiu.' });
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'forja projects:list': [dropped] },
    });
    expect(await new ProjectsService(fleet).execute('forja')).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A conexão com o servidor caiu.' },
    });
  });

  test('[PROJ0-BUS-U06] an answer that is not a list of projects is invalid-output', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR]),
      replies: { 'forja projects:list': [ok({ projects: 'nenhum' })] },
    });
    expect(await new ProjectsService(fleet).execute('forja')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-output',
        message:
          'projects: Invalid input: expected array, received string; invalid: Invalid input: expected array, received undefined',
      },
    });
  });

  test('[PROJ0-BUS-U07] a fleet that cannot say its machines fails the list', async () => {
    const fleet = new Fleet({ states: fail({ code: 'boom', message: 'b' }) });
    expect(await new ProjectsService(fleet).execute('forja')).toStrictEqual({
      ok: false,
      error: { code: 'boom', message: 'b' },
    });
  });
});
