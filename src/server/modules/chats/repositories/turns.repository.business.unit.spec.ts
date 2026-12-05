import { describe, expect, test } from 'vitest';
import { TurnsRepository } from './turns.repository';

describe('TurnsRepository', () => {
  test('[CHTURN-BUS-U01] a chat runs one turn at a time until it finishes', () => {
    const turns = new TurnsRepository();
    expect(turns.isRunning('a')).toBe(false);
    expect(turns.start('a')).toBe('turn-1');
    expect(turns.start('a')).toBeUndefined();
    expect(turns.start('b')).toBe('turn-2');
    expect([turns.isRunning('a'), turns.turnOf('a')]).toStrictEqual([true, 'turn-1']);
    turns.finish('a');
    expect([turns.isRunning('a'), turns.turnOf('a')]).toStrictEqual([false, undefined]);
    expect(turns.start('a')).toBe('turn-3');
  });

  test('[CHTURN-BUS-U02] halting calls the stop the provider handed over and marks the turn stopped', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.start('a');
    turns.bind('a', () => stopped.push('a'));
    expect(turns.stopped('a')).toBe(false);
    expect(turns.halt('a')).toBe(true);
    expect([stopped, turns.stopped('a')]).toStrictEqual([['a'], true]);
  });

  test('[CHTURN-BUS-U03] a halt asked before the provider hands over its stop happens when it does', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.start('a');
    expect(turns.halt('a')).toBe(true);
    expect(stopped).toStrictEqual([]);
    turns.bind('a', () => stopped.push('a'));
    expect(stopped).toStrictEqual(['a']);
  });

  test('[CHTURN-BUS-U04] without a running turn there is nothing to stop or bind', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.bind('a', () => stopped.push('a'));
    expect([turns.halt('a'), turns.stopped('a')]).toStrictEqual([false, false]);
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

  test('[CHTURN-BUS-U06] a request held waits for its answer, which reaches the turn once', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const ask = { kind: 'permission' as const, tool: 'Bash', input: 'ls' };
    expect(turns.hold('c2', ask)).toBeUndefined();
    const answered = turns.hold('c1', ask)?.answer;
    expect(turns.pending('c1')).toStrictEqual({ id: 'ask-1', ask });
    expect(turns.answer('c1', 'ask-1', { kind: 'questions', answers: {} })).toBe(false);
    expect(turns.answer('c1', 'ask-2', { kind: 'permission', decision: 'allow' })).toBe(false);
    expect(turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'allow' })).toBe(true);
    expect(await answered).toStrictEqual({ kind: 'permission', decision: 'allow' });
    expect(turns.pending('c1')).toBeNull();
    expect(turns.answer('c1', 'ask-1', { kind: 'permission', decision: 'deny' })).toBe(false);
  });

  test('[CHTURN-BUS-U08] the activity: turns working, turns asking and chats finished without being seen', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.start('c2');
    turns.hold('c2', { kind: 'permission', tool: 'Bash', input: 'ls' });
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
    turns.hold('c3', { kind: 'questions', questions: [] });
    expect(turns.activity()).toStrictEqual({
      working: [],
      asking: ['c2', 'c3'],
      approving: ['c2'],
      unread: [],
    });
  });

  test('[CHTURN-BUS-U12] releasing a turn that never began frees the chat without marking it unread', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.release('c1');
    expect([turns.isRunning('c1'), turns.seen('c1'), turns.start('c1')]).toStrictEqual([
      false,
      false,
      'turn-2',
    ]);
  });

  test('[CHTURN-BUS-U15] keeps who follows a running turn and the deadline it passed; without a turn, neither', () => {
    const turns = new TurnsRepository();
    expect(turns.follow('chamou', 'parte-1')).toBe(false);
    turns.late('chamou', 1000);
    expect([turns.followers('chamou'), turns.overdue('chamou')]).toStrictEqual([[], null]);
    turns.start('chamou');
    expect(turns.follow('chamou', 'parte-1')).toBe(true);
    expect(turns.follow('chamou', 'parte-2')).toBe(true);
    turns.late('chamou', 3_600_000);
    expect([turns.followers('chamou'), turns.overdue('chamou')]).toStrictEqual([
      ['parte-1', 'parte-2'],
      3_600_000,
    ]);
  });
});
