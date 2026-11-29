import { describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/terminal/mocks/scripted.mock';
import { SessionsRepository } from './sessions.repository';

function world() {
  const clock = new FixedClock();
  const shells = new ScriptedMock();
  const sessions = new SessionsRepository(clock);
  const shell = shells.open('/', {}, { cols: 80, rows: 24 });
  const added = shell.ok && sessions.add('loja', shell.value);
  return { clock, shells, sessions, added };
}

describe('SessionsRepository', () => {
  test('[TSESS-BUS-U01] keeps only the end of a long output, and reading from before it gives what is left', async () => {
    const w = world();
    w.shells.opened[0]?.say('a'.repeat(512 * 1024));
    w.shells.opened[0]?.say('fim');
    const chunk = await w.sessions.read('term-t1', 0, 1);
    expect([chunk?.data.length, chunk?.data.slice(-4), chunk?.next]).toStrictEqual([
      524288,
      'afim',
      524291,
    ]);
  });

  test('[TSESS-BUS-U02] an exit wakes who waits, with the code, and later reads do not wait', async () => {
    const w = world();
    const waiting = w.sessions.read('term-t1', 0, 1000);
    w.shells.opened[0]?.finish(2);
    expect(await waiting).toStrictEqual({ data: '', next: 0, exited: true, code: 2 });
    expect(await w.sessions.read('term-t1', 0, 1000)).toStrictEqual({
      data: '',
      next: 0,
      exited: true,
      code: 2,
    });
    expect([w.clock.sleeps, w.sessions.list('loja')]).toStrictEqual([
      [1000],
      [{ id: 'term-t1', sandbox: 'loja', number: 1, exited: true }],
    ]);
  });

  test('[TSESS-BUS-U03] with nothing new in time, an empty read; removing gives back the shell', async () => {
    const w = world();
    const waiting = w.sessions.read('term-t1', 0, 1000);
    await w.clock.elapse();
    expect(await waiting).toStrictEqual({ data: '', next: 0, exited: false, code: null });
    expect(w.sessions.remove('term-t1') === w.sessions.shell('term-t1')).toBe(false);
    expect([w.sessions.list(), w.sessions.remove('term-t1')]).toStrictEqual([[], undefined]);
    expect(await w.sessions.read('term-t1', 0, 1000)).toBe(undefined);
  });
});
