import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { ProjectsService } from '../services/projects.service';
import { ProjectsHandler } from './projects.handler';

describe('ProjectsHandler (validation)', () => {
  test('[PROJEC-VAL-U01] refuses an input out of the contract, and asks nothing of the machines', async () => {
    const fleet = new Fleet();
    const handler = new ProjectsHandler(new ProjectsService(fleet));
    expect(await dispatch(handler, { machine: 'forja', path: '/srv' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "path"' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });
});
