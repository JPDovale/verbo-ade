import { describe, expect, test } from 'vitest';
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
});
