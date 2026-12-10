import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LanesRepository } from '../repositories/lanes.repository';
import { OccupancyService } from '../services/occupancy.service';
import { OccupancyHandler } from './occupancy.handler';

describe('OccupancyHandler (validation)', () => {
  test('[OCCUPA-VAL-U01] refuses an input with a field the contract does not know', async () => {
    const handler = new OccupancyHandler(new OccupancyService(new LanesRepository()));
    expect(await dispatch(handler, { project: '/work/app' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "project"' },
    });
  });
});
