import { describe, expect, test } from 'vitest';
import { LanesRepository } from './lanes.repository';

const PROJECT = '/work/app';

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
});
