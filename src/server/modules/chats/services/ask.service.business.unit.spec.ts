import { describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FixedMock as FixedDeadlines } from '../../../shared/providers/deadlines/mocks/fixed.mock';
import { TurnsRepository } from '../repositories/turns.repository';
import { AskService } from './ask.service';
import { DeadlineService } from './deadline.service';
import { StopService } from './stop.service';

const QUESTIONS = {
  kind: 'questions' as const,
  questions: [{ question: 'Qual?', header: '', options: [], multiSelect: false }],
};

describe('AskService', () => {
  test('[ASK-BUS-U01] a request waits for the answer of the person and comes back with it', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const ask = { kind: 'permission' as const, tool: 'Bash', input: 'ls' };
    const answered = new AskService(turns, new DeadlineService()).execute('c1', ask);
    expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask });
    turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'allow' });
    expect(await answered).toStrictEqual({ kind: 'permission', decision: 'allow' });
  });

  test('[ASK-BUS-U02] without a turn, or with the turn stopped, a request is refused at once', async () => {
    const turns = new TurnsRepository();
    const asks = new AskService(turns, new DeadlineService());
    expect(await asks.execute('c1', QUESTIONS)).toStrictEqual({ kind: 'questions', answers: {} });
    turns.start('c1');
    new StopService(turns).execute('c1');
    expect(await asks.execute('c1', QUESTIONS)).toStrictEqual({ kind: 'questions', answers: {} });
    expect(turns.pending('c1')).toBeNull();
  });

  test('[ASK-BUS-U03] a request of a turn without a person is refused when its deadline passes; one the person follows waits', async () => {
    const clock = new FixedClock();
    const turns = new TurnsRepository();
    const deadlines = new FixedDeadlines({ turn: null, unattendedAsk: 600_000 });
    const asks = new AskService(turns, new DeadlineService(clock, deadlines));
    turns.start('c1');
    turns.start('c2');
    const ask = { kind: 'permission' as const, tool: 'Bash', input: 'ls' };
    const unattended = asks.execute('c1', ask, true);
    void asks.execute('c2', ask);
    expect(clock.sleeps).toStrictEqual([600_000]);
    await clock.elapse();
    expect(await unattended).toStrictEqual({ kind: 'permission', decision: 'deny' });
    expect([turns.pending('c1'), turns.pending('c2')]).toStrictEqual([null, { id: 'ask-2', ask }]);
  });
});
