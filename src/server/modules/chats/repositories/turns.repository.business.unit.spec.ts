import { describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FixedMock as FixedDeadlines } from '../../../shared/providers/deadlines/mocks/fixed.mock';
import { TurnsRepository } from './turns.repository';

describe('TurnsRepository', () => {
  test('[CHTURN-BUS-U01] a chat runs one turn at a time until it finishes', () => {
    const turns = new TurnsRepository();
    expect(turns.isRunning('a')).toBe(false);
    expect(turns.start('a')).toBe(true);
    expect(turns.start('a')).toBe(false);
    expect(turns.start('b')).toBe(true);
    expect(turns.isRunning('a')).toBe(true);
    turns.finish('a');
    expect(turns.isRunning('a')).toBe(false);
    expect(turns.start('a')).toBe(true);
  });

  test('[CHTURN-BUS-U02] stopping calls the stop the provider handed over', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.start('a');
    turns.bind('a', () => stopped.push('a'));
    expect(turns.stop('a')).toBe(true);
    expect(stopped).toStrictEqual(['a']);
  });

  test('[CHTURN-BUS-U03] a stop asked before the provider hands over its stop happens when it does', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.start('a');
    expect(turns.stop('a')).toBe(true);
    expect(stopped).toStrictEqual([]);
    turns.bind('a', () => stopped.push('a'));
    expect(stopped).toStrictEqual(['a']);
  });

  test('[CHTURN-BUS-U04] without a running turn there is nothing to stop or bind', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.bind('a', () => stopped.push('a'));
    expect(turns.stop('a')).toBe(false);
    expect(stopped).toStrictEqual([]);
  });

  test('[CHTURN-BUS-U05] keeps the text arriving in a running turn, until it is cleared or the turn ends', () => {
    const turns = new TurnsRepository();
    turns.arrive('a', { kind: 'text', text: 'nada' });
    expect(turns.arriving('a')).toBe(null);
    turns.start('a');
    turns.arrive('a', { kind: 'reasoning', text: 'Pens' });
    expect(turns.arriving('a')).toStrictEqual({ kind: 'reasoning', text: 'Pens' });
    turns.arrive('a', null);
    expect(turns.arriving('a')).toBe(null);
    turns.arrive('a', { kind: 'text', text: 'Ol' });
    turns.finish('a');
    expect(turns.arriving('a')).toBe(null);
  });

  test('[CHTURN-BUS-U06] a request waits for its answer, which reaches the turn once', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const ask = { kind: 'permission' as const, tool: 'Bash', input: 'ls' };
    const answered = turns.ask('c1', ask);
    expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask });
    expect(turns.answer('c1', 'ask-1', { kind: 'questions', answers: {} })).toBe(false);
    expect(turns.answer('c1', 'ask-2', { kind: 'permission', decision: 'allow' })).toBe(false);
    expect(turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'allow' })).toBe(true);
    expect(await answered).toStrictEqual({ kind: 'permission', decision: 'allow' });
    expect(turns.pending('c1')).toBeNull();
    expect(turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'deny' })).toBe(false);
  });

  test('[CHTURN-BUS-U07] stopping denies the request waiting; without a turn, or stopped, a request is denied at once', async () => {
    const turns = new TurnsRepository();
    const questions = {
      kind: 'questions' as const,
      questions: [{ question: 'Qual?', header: '', options: [], multiSelect: false }],
    };
    expect(await turns.ask('c1', questions)).toStrictEqual({ kind: 'questions', answers: {} });
    turns.start('c1');
    const answered = turns.ask('c1', { kind: 'permission', tool: 'Bash', input: 'ls' });
    expect(turns.stop('c1')).toBe(true);
    expect(await answered).toStrictEqual({ kind: 'permission', decision: 'deny' });
    expect(await turns.ask('c1', questions)).toStrictEqual({ kind: 'questions', answers: {} });
  });

  test('[CHTURN-BUS-U08] the activity: turns working, turns asking and chats finished without being seen', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.start('c2');
    void turns.ask('c2', { kind: 'permission', tool: 'Bash', input: 'ls' });
    expect(turns.activity()).toStrictEqual({
      working: ['c1'],
      asking: ['c2'],
      approving: ['c2'],
      unread: [],
    });
    turns.finish('c1');
    expect(turns.activity()).toStrictEqual({
      working: [],
      asking: ['c2'],
      approving: ['c2'],
      unread: ['c1'],
    });
    expect(turns.seen('c1')).toBe(true);
    expect(turns.seen('c1')).toBe(false);
    expect(turns.activity()).toStrictEqual({
      working: [],
      asking: ['c2'],
      approving: ['c2'],
      unread: [],
    });
    turns.start('c3');
    void turns.ask('c3', { kind: 'questions', questions: [] });
    expect(turns.activity()).toStrictEqual({
      working: [],
      asking: ['c2', 'c3'],
      approving: ['c2'],
      unread: [],
    });
  });

  test('[CHTURN-BUS-U09] a follower stops with its leader, and right away when the leader already stopped', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    ['chamou', 'parte-1', 'parte-2', 'sozinho'].forEach((chat) => {
      turns.start(chat);
      turns.bind(chat, () => stopped.push(chat));
    });
    expect(turns.follow('chamou', 'parte-1')).toBe(true);
    expect(turns.follow('ninguem', 'sozinho')).toBe(false);
    expect(turns.stop('chamou')).toBe(true);
    expect(stopped).toStrictEqual(['chamou', 'parte-1']);
    expect(turns.follow('chamou', 'parte-2')).toBe(true);
    expect(stopped).toStrictEqual(['chamou', 'parte-1', 'parte-2']);
  });

  test('[CHTURN-BUS-U10] an approval waits for the person like a permission; stopping approves nothing', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const ask = { kind: 'approval' as const, branch: 'feat/banco', items: ['a [r] m'] };
    const stopped = turns.ask('c1', ask);
    expect(turns.activity()).toStrictEqual({
      working: [],
      asking: ['c1'],
      approving: ['c1'],
      unread: [],
    });
    expect(turns.answer('c1', 'ask-1', { kind: 'questions', answers: {} })).toBe(false);
    turns.stop('c1');
    expect(await stopped).toStrictEqual({ kind: 'approval', approved: [] });
  });

  test('[CHTURN-BUS-U11] a request of a turn without a person is refused when its deadline passes; one the person follows waits', async () => {
    const clock = new FixedClock();
    const turns = new TurnsRepository(
      clock,
      new FixedDeadlines({ turn: null, unattendedAsk: 600_000 }),
    );
    turns.start('c1');
    turns.start('c2');
    const ask = { kind: 'permission' as const, tool: 'Bash', input: 'ls' };
    const unattended = turns.ask('c1', ask, true);
    turns.ask('c2', ask);
    expect(clock.sleeps).toStrictEqual([600_000]);
    await clock.elapse();
    expect(await unattended).toStrictEqual({ kind: 'permission', decision: 'deny' });
    expect([turns.pending('c1'), turns.pending('c2')]).toStrictEqual([null, { id: 'ask-2', ask }]);
  });

  test('[CHTURN-BUS-U13] a turn past its deadline is stopped and tells which deadline it passed', async () => {
    const clock = new FixedClock();
    const turns = new TurnsRepository(
      clock,
      new FixedDeadlines({ turn: 3_600_000, unattendedAsk: null }),
    );
    const stops: string[] = [];
    turns.start('c1');
    turns.bind('c1', () => stops.push('c1'));
    expect([clock.sleeps, turns.overdue('c1')]).toStrictEqual([[3_600_000], null]);
    await clock.elapse();
    expect([stops, turns.overdue('c1')]).toStrictEqual([['c1'], 3_600_000]);
  });

  test('[CHTURN-BUS-U14] a deadline of a turn that already finished touches nothing', async () => {
    const clock = new FixedClock();
    const turns = new TurnsRepository(
      clock,
      new FixedDeadlines({ turn: 3_600_000, unattendedAsk: null }),
    );
    const stops: string[] = [];
    turns.start('c1');
    turns.finish('c1');
    turns.start('c1');
    turns.bind('c1', () => stops.push('segundo'));
    await clock.elapse();
    expect([stops, turns.overdue('c1')]).toStrictEqual([['segundo'], 3_600_000]);
  });

  test('[CHTURN-BUS-U12] releasing a turn that never began frees the chat without marking it unread', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.release('c1');
    expect([turns.isRunning('c1'), turns.seen('c1'), turns.start('c1')]).toStrictEqual([
      false,
      false,
      true,
    ]);
  });
});
