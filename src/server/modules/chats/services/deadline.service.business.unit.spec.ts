import { describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FixedMock as FixedDeadlines } from '../../../shared/providers/deadlines/mocks/fixed.mock';
import { DeadlineService } from './deadline.service';

describe('DeadlineService', () => {
  test('[DEADLI-BUS-U01] calls back with the deadline of the kind once it passes', async () => {
    const clock = new FixedClock();
    const passed: number[] = [];
    const deadlines = new FixedDeadlines({ turn: 3_600_000, unattendedAsk: 600_000 });
    new DeadlineService(clock, deadlines).execute('unattendedAsk', (ms) => passed.push(ms));
    expect([clock.sleeps, passed]).toStrictEqual([[600_000], []]);
    await clock.elapse();
    expect(passed).toStrictEqual([600_000]);
  });

  test('[DEADLI-BUS-U02] without a deadline for the kind, or without a clock, nothing waits', async () => {
    const clock = new FixedClock();
    const passed: number[] = [];
    const deadlines = new FixedDeadlines({ turn: null, unattendedAsk: 600_000 });
    new DeadlineService(clock, deadlines).execute('turn', (ms) => passed.push(ms));
    new DeadlineService(undefined, deadlines).execute('unattendedAsk', (ms) => passed.push(ms));
    await clock.elapse();
    expect([clock.sleeps, passed]).toStrictEqual([[], []]);
  });
});
