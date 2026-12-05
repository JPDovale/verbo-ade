import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { defineEvents } from './events';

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
