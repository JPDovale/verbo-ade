import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { bridgeOf } from './bridge';
import { defineContract } from './contract';

const notes = defineContract('notes', {
  read: { input: z.strictObject({ id: z.string() }), output: z.string() },
});
const tags = defineContract('tags', {
  list: { input: z.strictObject({}), output: z.array(z.string()) },
});

describe('bridgeOf', () => {
  test('[BRIDGE-BUS-U01] each method invokes the channel of its operation with the input', async () => {
    const calls: unknown[] = [];
    const bridge = bridgeOf({ notes, tags }, (channel, input) => {
      calls.push([channel, input]);
      return Promise.resolve({ ok: true, value: channel });
    });
    expect(await bridge.notes.read({ id: 'a' })).toStrictEqual({ ok: true, value: 'notes:read' });
    expect(await bridge.tags.list({})).toStrictEqual({ ok: true, value: 'tags:list' });
    expect(calls).toStrictEqual([
      ['notes:read', { id: 'a' }],
      ['tags:list', {}],
    ]);
  });

  test('[BRIDGE-BUS-U02] the bridge has one entry per module and per operation, and on for the events', () => {
    const bridge = bridgeOf({ notes, tags }, () => Promise.resolve(null));
    expect(Object.keys(bridge)).toStrictEqual(['notes', 'tags', 'on']);
    expect(Object.keys(bridge.notes)).toStrictEqual(['read']);
  });

  test('[BRIDGE-BUS-U03] on subscribes through what the preload gives; without it, no event ever comes', () => {
    const asked: string[] = [];
    const bridge = bridgeOf(
      { notes },
      () => Promise.resolve(null),
      (channel) => {
        asked.push(channel);
        return () => asked.push(`off ${channel}`);
      },
    );
    const off = bridge.on('notes:changed', () => {});
    off();
    expect(asked).toStrictEqual(['notes:changed', 'off notes:changed']);
    const silent = bridgeOf({ notes }, () => Promise.resolve(null));
    expect(silent.on('notes:changed', () => {})()).toBe(undefined);
  });
});
