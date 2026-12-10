import { describe, expect, test } from 'vitest';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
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

  test('[RUNS-BUS-U13] the barrier of a sandbox: its project at the limit, or only the machine, counting the ones going up or up in every project', () => {
    const runs = new RunsRepository();
    const a2 = recordOf('a2', '/repos/a');
    const b2 = recordOf('b2', '/repos/b');
    const all = [recordOf('a1', '/repos/a'), a2, recordOf('b1', '/repos/b'), b2];
    runs.set('a1', 'running');
    runs.set('b1', 'preparing');
    expect(runs.barrier(a2, all, { project: 1, machine: 5 })).toBe('project');
    expect(runs.barrier(b2, all, { project: 1, machine: 2 })).toBe('project');
    expect(runs.barrier(b2, all, { project: 2, machine: 2 })).toBe('machine');
    expect(runs.barrier(a2, all, { project: null, machine: 3 })).toBe(null);
    expect(runs.barrier(a2, all, { project: null, machine: null })).toBe(null);
  });

  test('[RUNS-BUS-U14] the slots of the tests and the sandbox itself hold no place in the limit', () => {
    const runs = new RunsRepository();
    const slot = { ...recordOf('tests-a-1', '/repos/a'), kind: 'slot' as const };
    const own = recordOf('a1', '/repos/a');
    const all = [slot, own];
    runs.set('tests-a-1', 'running');
    runs.set('a1', 'running');
    expect(runs.barrier(own, all, { project: 1, machine: 1 })).toBe(null);
    expect(runs.barrier(slot, all, { project: 1, machine: 1 })).toBe(null);
  });

  test('[RUNS-BUS-U15] the reason of a sandbox in the queue is told to the clients only when it changes, without touching the state', () => {
    const transport = new RecordedMock();
    const runs = new RunsRepository(undefined, transport);
    const heard: string[] = [];
    runs.watch((id) => heard.push(id));
    runs.set('a2', 'queued');
    runs.wait('a2', 'project');
    runs.wait('a2', 'project');
    runs.wait('a2', 'machine');
    runs.wait('a2', 'project');
    runs.wait('b1', 'machine');
    expect(runs.reason('a2')).toBe('project');
    expect(runs.reason('b1')).toBe(undefined);
    expect(heard).toStrictEqual(['a2']);
    expect(transport.published).toStrictEqual([
      { name: 'sandboxes:changed', data: { id: 'a2' } },
      { name: 'sandboxes:changed', data: { id: 'a2' } },
      { name: 'sandboxes:changed', data: { id: 'a2' } },
      { name: 'sandboxes:changed', data: { id: 'a2' } },
    ]);
  });

  test('[RUNS-BUS-U16] leaving the queue forgets the reason, and without a limit of the machine there is none', () => {
    const runs = new RunsRepository();
    runs.set('a2', 'queued');
    runs.wait('a2', 'machine');
    runs.set('a2', 'preparing');
    expect(runs.reason('a2')).toBe(undefined);
    runs.set('a3', 'queued');
    runs.wait('a3');
    expect(runs.reason('a3')).toBe(undefined);
  });

  test('[RUNS-BUS-U17] the limit of the machine is read again by whoever decides: a new number, or none, tells the watchers once, and the same one does not', () => {
    const runs = new RunsRepository();
    const file: { limit: number | null } = { limit: 2 };
    const told: (number | null)[] = [];
    runs.watchMachine(() => told.push(runs.machine()));
    expect([runs.machine(), runs.reread()]).toStrictEqual([null, null]);
    runs.readMachine(() => file.limit);
    expect([runs.machine(), runs.reread()]).toStrictEqual([2, 2]);
    file.limit = 5;
    expect([runs.reread(), runs.reread()]).toStrictEqual([5, 5]);
    file.limit = null;
    expect([runs.reread(), runs.machine()]).toStrictEqual([null, null]);
    expect(told).toStrictEqual([5, null]);
  });
});

/** Um sandbox do projeto dado. */
function recordOf(id: string, project: string): SandboxRecord {
  return {
    id,
    project,
    name: id,
    path: `${project}-${id}`,
    from: 'main',
    branch: id,
    ports: {},
    open: null,
    prepared: true,
    created: '2026-12-01T10:00:00.000Z',
    kind: 'sandbox',
  };
}
