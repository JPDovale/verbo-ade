import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import type { Supervised } from '../../../shared/providers/supervisor/supervisor.provider';
import { RunsRepository } from './runs.repository';

/** O tanto de saída que o repositório guarda por sandbox. */
const KEEP = 256 * 1024;

/** Um comando rodando, para ligar a um sandbox. */
const supervised: Supervised = {
  onOutput: () => null,
  stop: () => Promise.resolve(),
  exit: Promise.resolve(0),
  expired: () => false,
  pid: 1001,
};

describe('RunsRepository', () => {
  test('[RUNS-BUS-U01] a sandbox nobody started is stopped, without error, output or command', () => {
    const runs = new RunsRepository();
    expect(runs.status('a')).toBe('stopped');
    expect(runs.error('a')).toBe(null);
    expect(runs.log('a')).toBe('');
    expect(runs.current('a')).toBe(undefined);
    expect(runs.active()).toStrictEqual([]);
  });

  test('[RUNS-BUS-U02] the error stays only with failed', () => {
    const runs = new RunsRepository();
    runs.set('a', 'running', 'ignorado');
    expect(runs.status('a')).toBe('running');
    expect(runs.error('a')).toBe(null);
    runs.set('a', 'failed', 'A aplicação saiu com o código 1.');
    expect(runs.status('a')).toBe('failed');
    expect(runs.error('a')).toBe('A aplicação saiu com o código 1.');
    runs.set('a', 'starting');
    expect(runs.error('a')).toBe(null);
    expect(runs.status('b')).toBe('stopped');
  });

  test('[RUNS-BUS-U03] the output loses the terminal colors, titles and carriage returns', () => {
    const runs = new RunsRepository();
    runs.append('a', '\u001b[32m✓\u001b[0m pronto\r\n');
    runs.append('a', '\u001b]0;vite\u0007\u001b[2K\u001b[1Gporta 20000\rfim\n');
    expect(runs.log('a')).toBe('✓ pronto\nporta 20000\nfim\n');
    expect(runs.log('b')).toBe('');
  });

  test('[RUNS-BUS-U04] past the limit only the end of the output is kept', () => {
    const runs = new RunsRepository();
    runs.append('a', `começo${'a'.repeat(KEEP)}`);
    expect(runs.log('a')).toBe('a'.repeat(KEEP));
    runs.append('a', 'b');
    expect(runs.log('a')).toBe(`${'a'.repeat(KEEP - 1)}b`);
  });

  test('[RUNS-BUS-U05] the bound command makes the sandbox active until it is unbound', () => {
    const runs = new RunsRepository();
    runs.bind('a', supervised);
    runs.set('b', 'failed', 'caiu');
    expect(runs.current('a')).toBe(supervised);
    expect(runs.active()).toStrictEqual(['a']);
    runs.bind('a', undefined);
    expect(runs.current('a')).toBe(undefined);
    expect(runs.active()).toStrictEqual([]);
  });

  test('[RUNS-BUS-U06] forget erases everything a sandbox had in memory', () => {
    const runs = new RunsRepository();
    runs.set('a', 'failed', 'caiu');
    runs.append('a', 'saída\n');
    runs.forget('a');
    expect(runs.status('a')).toBe('stopped');
    expect(runs.error('a')).toBe(null);
    expect(runs.log('a')).toBe('');
  });

  test('[RUNS-BUS-U07] a sandbox on its way up is active even before a command is bound', () => {
    const runs = new RunsRepository();
    runs.set('a', 'preparing');
    runs.set('b', 'stopped');
    runs.set('c', 'running');
    expect(runs.active()).toStrictEqual(['a', 'c']);
  });

  test('[RUNS-BUS-U08] keeps the output clean and also as a terminal shows it, with the colors', () => {
    const runs = new RunsRepository();
    const green = `${String.fromCharCode(27)}[32mok${String.fromCharCode(27)}[0m\r\n`;
    runs.append('a', green);
    expect([runs.log('a'), runs.screen('a'), runs.screen('b')]).toStrictEqual(['ok\n', green, '']);
    runs.append('a', 'x'.repeat(256 * 1024));
    expect([runs.screen('a').length, runs.log('a').length]).toStrictEqual([262144, 262144]);
  });

  test('[RUNS-BUS-U09] idle counts from the last use, or from when the server started; without a clock it is 0', () => {
    const clock = new FixedMock('2026-12-01T10:00:00.000Z');
    const runs = new RunsRepository(clock);
    clock.set('2026-12-01T10:30:00.000Z');
    expect(runs.idle('a')).toBe(30 * 60_000);
    runs.touch('a');
    clock.set('2026-12-01T10:45:00.000Z');
    expect(runs.idle('a')).toBe(15 * 60_000);
    expect(runs.idle('b')).toBe(45 * 60_000);
    expect(new RunsRepository().idle('a')).toBe(0);
  });

  test('[RUNS-BUS-U10] the queue keeps the order of arrival, and setting queued again keeps the place', () => {
    const runs = new RunsRepository();
    runs.set('b', 'queued');
    runs.set('a', 'queued');
    runs.set('c', 'queued');
    runs.set('b', 'queued');
    expect(runs.waiting()).toStrictEqual(['b', 'a', 'c']);
    runs.set('a', 'preparing');
    expect(runs.waiting()).toStrictEqual(['b', 'c']);
  });

  test('[RUNS-BUS-U11] the watchers hear each change of state, and only changes', () => {
    const runs = new RunsRepository();
    const heard: string[] = [];
    runs.watch((id, status) => heard.push(`${id}:${status}`));
    runs.set('a', 'running');
    runs.set('a', 'running');
    runs.set('a', 'stopped');
    expect(heard).toStrictEqual(['a:running', 'a:stopped']);
  });

  test('[RUNS-BUS-U12] the health of each port is kept only while the sandbox is going up or up', () => {
    const runs = new RunsRepository();
    runs.heal('loja-t1', 'PORT', true);
    expect(runs.health('loja-t1')).toStrictEqual({});
    runs.set('loja-t1', 'starting');
    runs.heal('loja-t1', 'PORT', true);
    runs.heal('loja-t1', 'API_PORT', false);
    runs.set('loja-t1', 'running');
    runs.heal('loja-t1', 'API_PORT', true);
    expect(runs.health('loja-t1')).toStrictEqual({ PORT: true, API_PORT: true });
    runs.set('loja-t1', 'stopping');
    expect(runs.health('loja-t1')).toStrictEqual({});
    runs.heal('loja-t1', 'PORT', true);
    expect(runs.health('loja-t1')).toStrictEqual({});
  });
});
