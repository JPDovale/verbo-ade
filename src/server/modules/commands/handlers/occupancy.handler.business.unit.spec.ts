import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LanesRepository } from '../repositories/lanes.repository';
import { OccupancyService } from '../services/occupancy.service';
import { OccupancyHandler } from './occupancy.handler';

/** Um comando da fila, pelo id. */
function command(id: string) {
  return { id, command: `pnpm test ${id}`, cwd: '/work/app', since: '2026-12-05T10:00:00.000Z' };
}

/** Duas filas: na do app, `a` roda e `b` espera; na outra, `c` roda. */
function handler(): OccupancyHandler {
  const lanes = new LanesRepository();
  void lanes.enter('/work/app', '1/a', command('a'), 1);
  void lanes.enter('/work/app', '1/b', command('b'), 1);
  void lanes.enter('/work/other', '2/c', command('c'), 1);
  return new OccupancyHandler(new OccupancyService(lanes));
}

describe('OccupancyHandler', () => {
  test('[OCCUPA-BUS-U01] gives what the service counts, summing the lanes of every project', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { running: 2, queued: 1 },
    });
  });
});
