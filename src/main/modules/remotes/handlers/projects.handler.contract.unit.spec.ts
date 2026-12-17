import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ProjectsService } from '../services/projects.service';
import { ProjectsHandler } from './projects.handler';

const LISTED = {
  projects: [{ path: '/srv/loja', name: 'loja', person: 'ana', primary: '/srv/base' }],
  invalid: [{ scope: 'project', path: '/srv/velho/.verbo/verbo.yaml', message: 'não abre' }],
};

describe('ProjectsHandler (contract)', () => {
  test('[PROJEC-CTR-U01] serves the projects operation of the remotes contract', () => {
    expect(new ProjectsHandler(new ProjectsService(new Fleet())).contract).toBe(
      remotesContract.projects,
    );
  });

  test('[PROJEC-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const fleet = new Fleet({ replies: { 'local projects:list': [ok(LISTED)] } });
    const handler = new ProjectsHandler(new ProjectsService(fleet));
    expect(await dispatch(handler, { machine: 'local' })).toStrictEqual({
      ok: true,
      value: LISTED,
    });
  });
});
