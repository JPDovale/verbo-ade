import { describe, expect, test } from 'vitest';
import { Bus } from './bus';

describe('Bus', () => {
  test('[BUS-BUS-U01] what is emitted reaches those who listen to that channel, until they stop', () => {
    const bus = new Bus();
    const heard: unknown[] = [];
    const off = bus.subscribe('notes:changed', (data) => heard.push(['a', data]));
    bus.subscribe('notes:changed', (data) => heard.push(['b', data]));
    bus.subscribe('tags:changed', (data) => heard.push(['c', data]));
    bus.emit('notes:changed', { id: 1 });
    off();
    bus.emit('notes:changed', { id: 2 });
    bus.emit('nobody:listens', { id: 3 });
    expect(heard).toStrictEqual([
      ['a', { id: 1 }],
      ['b', { id: 1 }],
      ['b', { id: 2 }],
    ]);
  });
});
