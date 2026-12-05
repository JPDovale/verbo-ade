import { describe, expect, test } from 'vitest';
import { LanesRepository } from '../repositories/lanes.repository';
import { StateService } from './state.service';

const COMMAND = { id: 'a', command: 'vitest', cwd: '/work/app', since: '2026-12-05T10:00:00.000Z' };

describe('StateService', () => {
  test('[CMSTAS-BUS-U01] what runs and what waits in the lane of the project now', async () => {
    const lanes = new LanesRepository();
    await lanes.enter('/work/app', '1/a', COMMAND, 1);
    void lanes.enter('/work/app', '2/b', { ...COMMAND, id: 'b' }, 1);
    const service = new StateService(lanes);
    expect(service.execute('/work/app')).toStrictEqual({
      running: [COMMAND],
      waiting: [{ ...COMMAND, id: 'b' }],
    });
    expect(service.execute('/work/other')).toStrictEqual({ running: [], waiting: [] });
  });
});
