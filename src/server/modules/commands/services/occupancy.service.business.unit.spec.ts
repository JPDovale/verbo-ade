import { describe, expect, test } from 'vitest';
import { LanesRepository } from '../repositories/lanes.repository';
import { OccupancyService } from './occupancy.service';

/** Um comando da fila, pelo id. */
function command(id: string) {
  return { id, command: `pnpm test ${id}`, cwd: '/work/app', since: '2026-12-05T10:00:00.000Z' };
}

describe('OccupancyService', () => {
  test('[OCCU0-BUS-U01] passes on the running and the waiting of every lane', () => {
    const lanes = new LanesRepository();
    void lanes.enter('/work/app', '1/a', command('a'), 1);
    void lanes.enter('/work/app', '1/b', command('b'), 1);
    void lanes.enter('/work/other', '2/c', command('c'), 1);
    expect(new OccupancyService(lanes).execute()).toStrictEqual({ running: 2, queued: 1 });
  });

  test('[OCCU0-BUS-U02] no lane is nothing running and nothing waiting', () => {
    expect(new OccupancyService(new LanesRepository()).execute()).toStrictEqual({
      running: 0,
      queued: 0,
    });
  });
});
