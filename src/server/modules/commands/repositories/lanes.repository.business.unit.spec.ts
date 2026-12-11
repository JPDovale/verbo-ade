import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LanesRepository } from './lanes.repository';

const PROJECT = '/work/app';
const OTHER = '/work/other';
const THIRD = '/work/third';

/** Um comando da fila, pelo id. */
function command(id: string) {
  return { id, command: `pnpm test ${id}`, cwd: PROJECT, since: '2026-12-05T10:00:00.000Z' };
}

/** Anota o nome quando a entrada na fila resolve (o comando pode rodar). */
function track(entered: Promise<void>, order: string[], name: string): void {
  void entered.then(() => order.push(name));
}

/** Deixa as promessas já resolvidas andarem. */
async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('LanesRepository', () => {
  test('[CMLANR-BUS-U01] each turn gets its own key', () => {
    const lanes = new LanesRepository();
    expect([lanes.open(), lanes.open(), lanes.open()]).toStrictEqual(['1', '2', '3']);
  });

  test('[CMLANR-BUS-U02] a command runs at once while there is a free slot, and the lane shows it running', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    track(lanes.enter(PROJECT, '1/a', command('a'), 2), order, 'a');
    track(lanes.enter(PROJECT, '1/b', command('b'), 2), order, 'b');
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('a'), command('b')],
      waiting: [],
    });
  });

  test('[CMLANR-BUS-U03] past the concurrency the next ones wait in arrival order, and a free slot goes to the oldest', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    track(lanes.enter(PROJECT, '1/a', command('a'), 1), order, 'a');
    track(lanes.enter(PROJECT, '2/b', command('b'), 1), order, 'b');
    track(lanes.enter(PROJECT, '3/c', command('c'), 1), order, 'c');
    await flush();
    expect(order).toStrictEqual(['a']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('a')],
      waiting: [command('b'), command('c')],
    });
    lanes.leave(PROJECT, '1/a', 1);
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(PROJECT)).toStrictEqual({ running: [command('b')], waiting: [command('c')] });
  });

  test('[CMLANR-BUS-U04] a waiting command that leaves is released and leaves the line; an empty lane is gone', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    track(lanes.enter(PROJECT, '1/a', command('a'), 1), order, 'a');
    track(lanes.enter(PROJECT, '2/b', command('b'), 1), order, 'b');
    lanes.leave(PROJECT, '2/b', 1);
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(PROJECT)).toStrictEqual({ running: [command('a')], waiting: [] });
    lanes.leave(PROJECT, '1/a', 1);
    expect(lanes.view(PROJECT)).toStrictEqual({ running: [], waiting: [] });
  });

  test('[CMLANR-BUS-U05] a larger concurrency admits as many waiting as fit; projects do not share a lane', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    track(lanes.enter(PROJECT, '1/a', command('a'), 1), order, 'a');
    track(lanes.enter(PROJECT, '2/b', command('b'), 1), order, 'b');
    track(lanes.enter(PROJECT, '3/c', command('c'), 1), order, 'c');
    track(lanes.enter('/work/other', '4/d', command('d'), 1), order, 'd');
    lanes.leave(PROJECT, '1/a', 3);
    lanes.leave('/work/nowhere', '9/z', 1);
    await flush();
    expect(order).toStrictEqual(['a', 'd', 'b', 'c']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('b'), command('c')],
      waiting: [],
    });
    expect(lanes.view('/work/other')).toStrictEqual({ running: [command('d')], waiting: [] });
  });

  test('[CMLANR-BUS-U06] with the limit of the machine, the lanes of all the projects share it: past it, a command with room in its lane waits for the machine', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(2);
    track(lanes.enter(PROJECT, '1/a', command('a'), 2), order, 'a');
    track(lanes.enter(OTHER, '2/b', command('b'), 2), order, 'b');
    track(lanes.enter(PROJECT, '3/c', command('c'), 2), order, 'c');
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('a')],
      waiting: [{ ...command('c'), waitsFor: 'machine' }],
    });
    expect(lanes.view(OTHER)).toStrictEqual({ running: [command('b')], waiting: [] });
  });

  test('[CMLANR-BUS-U07] a free place of the machine goes to the oldest waiting, whatever the project', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(1);
    track(lanes.enter(PROJECT, '1/a', command('a'), 2), order, 'a');
    track(lanes.enter(OTHER, '2/b', command('b'), 2), order, 'b');
    track(lanes.enter(PROJECT, '3/c', command('c'), 2), order, 'c');
    lanes.leave(PROJECT, '1/a', 2);
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(OTHER)).toStrictEqual({ running: [command('b')], waiting: [] });
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [],
      waiting: [{ ...command('c'), waitsFor: 'machine' }],
    });
  });

  test('[CMLANR-BUS-U08] the oldest waiting is skipped while its own lane is full, and the next one takes the place', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(2);
    track(lanes.enter(PROJECT, '1/a', command('a'), 1), order, 'a');
    track(lanes.enter(THIRD, '2/t', command('t'), 1), order, 't');
    track(lanes.enter(PROJECT, '3/c', command('c'), 1), order, 'c');
    track(lanes.enter(OTHER, '4/b', command('b'), 1), order, 'b');
    expect([lanes.view(PROJECT).waiting, lanes.view(OTHER).waiting]).toStrictEqual([
      [{ ...command('c'), waitsFor: 'project' }],
      [{ ...command('b'), waitsFor: 'machine' }],
    ]);
    lanes.leave(THIRD, '2/t', 1);
    await flush();
    expect(order).toStrictEqual(['a', 't', 'b']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('a')],
      waiting: [{ ...command('c'), waitsFor: 'project' }],
    });
    expect(lanes.view(OTHER)).toStrictEqual({ running: [command('b')], waiting: [] });
  });

  test('[CMLANR-BUS-U09] raising the limit of the machine, or clearing it, wakes the ones waiting at once', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(1);
    track(lanes.enter(PROJECT, '1/a', command('a'), 2), order, 'a');
    track(lanes.enter(OTHER, '2/b', command('b'), 1), order, 'b');
    track(lanes.enter(PROJECT, '3/c', command('c'), 2), order, 'c');
    lanes.wake(2);
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    lanes.wake(null);
    await flush();
    expect(order).toStrictEqual(['a', 'b', 'c']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('a'), command('c')],
      waiting: [],
    });
  });

  test('[CMLANR-BUS-U10] lowering the limit of the machine stops nothing: the next ones wait', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(3);
    track(lanes.enter(PROJECT, '1/a', command('a'), 3), order, 'a');
    track(lanes.enter(PROJECT, '2/b', command('b'), 3), order, 'b');
    lanes.wake(1);
    track(lanes.enter(PROJECT, '3/c', command('c'), 3), order, 'c');
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [command('a'), command('b')],
      waiting: [{ ...command('c'), waitsFor: 'machine' }],
    });
  });

  test('[CMLANR-BUS-U11] the lane frees a place while the machine stays full: the reason goes from the project to the machine, and the clients are told', () => {
    const transport = new RecordedMock();
    const lanes = new LanesRepository(transport);
    lanes.limit(3);
    void lanes.enter(PROJECT, '1/a', command('a'), 1);
    void lanes.enter(OTHER, '2/b', command('b'), 2);
    void lanes.enter(OTHER, '3/d', command('d'), 2);
    void lanes.enter(PROJECT, '4/c', command('c'), 1);
    expect(lanes.view(PROJECT).waiting).toStrictEqual([{ ...command('c'), waitsFor: 'project' }]);
    lanes.wake(2);
    lanes.leave(PROJECT, '1/a', 1);
    expect(lanes.view(PROJECT)).toStrictEqual({
      running: [],
      waiting: [{ ...command('c'), waitsFor: 'machine' }],
    });
    expect(transport.published).toStrictEqual([
      { name: 'commands:changed', data: { project: PROJECT } },
      { name: 'commands:changed', data: { project: OTHER } },
      { name: 'commands:changed', data: { project: OTHER } },
      { name: 'commands:changed', data: { project: PROJECT } },
      { name: 'commands:changed', data: { project: PROJECT } },
    ]);
  });

  test('[CMLANR-BUS-U12] the lane fills up while waiting for the machine: the reason goes from the machine to the project, and the clients are told', () => {
    const transport = new RecordedMock();
    const lanes = new LanesRepository(transport);
    lanes.limit(2);
    void lanes.enter(PROJECT, '1/a', command('a'), 2);
    void lanes.enter(OTHER, '2/b', command('b'), 1);
    void lanes.enter(PROJECT, '3/c', command('c'), 2);
    expect(lanes.view(PROJECT).waiting).toStrictEqual([{ ...command('c'), waitsFor: 'machine' }]);
    void lanes.enter(PROJECT, '4/e', command('e'), 1);
    expect(lanes.view(PROJECT).waiting).toStrictEqual([
      { ...command('c'), waitsFor: 'project' },
      { ...command('e'), waitsFor: 'project' },
    ]);
    expect(transport.published).toStrictEqual([
      { name: 'commands:changed', data: { project: PROJECT } },
      { name: 'commands:changed', data: { project: OTHER } },
      { name: 'commands:changed', data: { project: PROJECT } },
      { name: 'commands:changed', data: { project: PROJECT } },
    ]);
  });

  test('[CMLANR-BUS-U13] a change of the limit of the machine tells each project whose reason changed, even the ones that did not move', () => {
    const transport = new RecordedMock();
    const lanes = new LanesRepository(transport);
    void lanes.enter(PROJECT, '1/a', command('a'), 1);
    void lanes.enter(PROJECT, '2/c', command('c'), 1);
    void lanes.enter(OTHER, '3/b', command('b'), 1);
    void lanes.enter(OTHER, '4/d', command('d'), 1);
    lanes.wake(2);
    expect([lanes.view(PROJECT).waiting, lanes.view(OTHER).waiting]).toStrictEqual([
      [{ ...command('c'), waitsFor: 'project' }],
      [{ ...command('d'), waitsFor: 'project' }],
    ]);
    lanes.wake(2);
    lanes.wake(null);
    expect([lanes.view(PROJECT).waiting, lanes.view(OTHER).waiting]).toStrictEqual([
      [command('c')],
      [command('d')],
    ]);
    expect(transport.published.slice(4)).toStrictEqual([
      { name: 'commands:changed', data: { project: PROJECT } },
      { name: 'commands:changed', data: { project: OTHER } },
      { name: 'commands:changed', data: { project: PROJECT } },
      { name: 'commands:changed', data: { project: OTHER } },
    ]);
  });

  test('[CMLANR-BUS-U14] the limit of the machine falls to none by limit (the file gone or unreadable): the leave of a command brings up the one that waited for the machine in another project', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(1);
    track(lanes.enter(PROJECT, '1/a', command('a'), 1), order, 'a');
    track(lanes.enter(OTHER, '2/b', command('b'), 1), order, 'b');
    await flush();
    expect(lanes.view(OTHER)).toStrictEqual({
      running: [],
      waiting: [{ ...command('b'), waitsFor: 'machine' }],
    });
    lanes.limit(null);
    lanes.leave(PROJECT, '1/a', 1);
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(OTHER)).toStrictEqual({ running: [command('b')], waiting: [] });
  });

  test('[CMLANR-BUS-U15] a new limit of the machine read at a command wakes the ones waiting at once, and the same limit again moves nothing', async () => {
    const lanes = new LanesRepository();
    const order: string[] = [];
    lanes.limit(1);
    track(lanes.enter(PROJECT, '1/a', command('a'), 2), order, 'a');
    track(lanes.enter(OTHER, '2/b', command('b'), 2), order, 'b');
    track(lanes.enter(THIRD, '3/c', command('c'), 2), order, 'c');
    lanes.limit(1);
    await flush();
    expect(order).toStrictEqual(['a']);
    lanes.limit(2);
    await flush();
    expect(order).toStrictEqual(['a', 'b']);
    expect(lanes.view(THIRD)).toStrictEqual({
      running: [],
      waiting: [{ ...command('c'), waitsFor: 'machine' }],
    });
  });

  test('[CMLANR-BUS-U16] the occupancy sums the running and the waiting of the lanes of every project', async () => {
    const lanes = new LanesRepository();
    lanes.limit(3);
    void lanes.enter(PROJECT, '1/a', command('a'), 2);
    void lanes.enter(PROJECT, '1/b', command('b'), 2);
    void lanes.enter(PROJECT, '1/c', command('c'), 2);
    void lanes.enter(OTHER, '2/d', command('d'), 1);
    void lanes.enter(THIRD, '3/e', command('e'), 1);
    await flush();
    expect(lanes.occupancy()).toStrictEqual({ running: 3, queued: 2 });
  });

  test('[CMLANR-BUS-U17] with no lane at all, nothing runs and nothing waits', () => {
    expect(new LanesRepository().occupancy()).toStrictEqual({ running: 0, queued: 0 });
  });
});
