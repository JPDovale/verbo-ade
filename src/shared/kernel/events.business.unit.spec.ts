import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { defineEvents, eventData, eventReader } from './events';

describe('defineEvents', () => {
  test('[EVENTS-BUS-U01] each event gets the channel <namespace>:<name> and keeps its schema', () => {
    const changed = z.strictObject({ id: z.string() });
    const wrote = z.strictObject({});
    const events = defineEvents('notes', { changed, wrote });
    expect(events).toStrictEqual({
      changed: { channel: 'notes:changed', data: changed },
      wrote: { channel: 'notes:wrote', data: wrote },
    });
  });
});

describe('eventReader', () => {
  const catalog = {
    notes: defineEvents('notes', { changed: z.strictObject({ id: z.string() }) }),
  };

  test('[EVENTS-BUS-U02] an event of the catalog comes validated, tolerating fields it does not know', () => {
    const read = eventReader(catalog);
    expect(read('notes:changed', { id: 'n1' })).toStrictEqual({ data: { id: 'n1' } });
    expect(read('notes:changed', { id: 'n1', extra: 1 })).toStrictEqual({ data: { id: 'n1' } });
  });

  test('[EVENTS-BUS-U03] a channel outside the catalog or data that does not fit never comes', () => {
    const read = eventReader(catalog);
    expect(read('notes:gone', { id: 'n1' })).toBe(undefined);
    expect(read('notes:changed', { id: 3 })).toBe(undefined);
  });
});

describe('eventData', () => {
  const events = defineEvents('notes', { changed: z.strictObject({ id: z.string().min(3) }) });

  test('[EVENTS-BUS-U04] what an event carries goes out checked by its schema, or is invalid-event', () => {
    expect(eventData(events.changed, { id: 'n10' })).toStrictEqual({
      ok: true,
      value: { id: 'n10' },
    });
    expect(eventData(events.changed, { id: 'n1' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-event',
        message: 'notes:changed: id: Too small: expected string to have >=3 characters',
      },
    });
  });
});
