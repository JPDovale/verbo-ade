import { describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FixedMock as FixedDeadlines } from '../../../shared/providers/deadlines/mocks/fixed.mock';
import { TurnsRepository } from '../repositories/turns.repository';
import { DeadlineService } from './deadline.service';
import { OccupyService } from './occupy.service';
import { StopService } from './stop.service';

/** Os turnos e o `occupy` com o prazo de uma hora por turno, no relógio dado. */
function world(clock: FixedClock) {
  const turns = new TurnsRepository();
  const deadline = new DeadlineService(
    clock,
    new FixedDeadlines({ turn: 3_600_000, unattendedAsk: null }),
  );
  return { turns, occupy: new OccupyService(turns, deadline, new StopService(turns)) };
}

describe('OccupyService', () => {
  test('[OCCUPY-BUS-U01] a chat runs one turn at a time', () => {
    const turns = new TurnsRepository();
    const occupy = new OccupyService(turns, new DeadlineService(), new StopService(turns));
    expect([occupy.execute('a'), occupy.execute('a'), occupy.execute('b')]).toStrictEqual([
      true,
      false,
      true,
    ]);
    expect(turns.isRunning('a')).toBe(true);
  });

  test('[OCCUPY-BUS-U02] a turn past its deadline is stopped and tells which deadline it passed', async () => {
    const clock = new FixedClock();
    const { turns, occupy } = world(clock);
    const stops: string[] = [];
    occupy.execute('c1');
    turns.bind('c1', () => stops.push('c1'));
    expect([clock.sleeps, turns.overdue('c1')]).toStrictEqual([[3_600_000], null]);
    await clock.elapse();
    expect([stops, turns.overdue('c1')]).toStrictEqual([['c1'], 3_600_000]);
  });

  test('[OCCUPY-BUS-U03] a deadline of a turn that already finished touches nothing', async () => {
    const clock = new FixedClock();
    const { turns, occupy } = world(clock);
    const stops: string[] = [];
    occupy.execute('c1');
    turns.finish('c1');
    occupy.execute('c1');
    turns.bind('c1', () => stops.push('segundo'));
    await clock.elapse();
    expect([stops, turns.overdue('c1')]).toStrictEqual([['segundo'], 3_600_000]);
  });
});
