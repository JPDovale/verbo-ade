import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { tolerate } from './tolerant';

const note = z.strictObject({
  id: z.string(),
  tags: z.array(z.strictObject({ name: z.string() })),
});

describe('tolerate', () => {
  test('[TOLERA-BUS-U01] a value the schema reads comes as it is', () => {
    expect(tolerate(note, { id: 'a', tags: [] })).toStrictEqual({
      success: true,
      data: { id: 'a', tags: [] },
    });
  });

  test('[TOLERA-BUS-U02] fields the reader does not know, at the top and deep in a list, are left out and the rest is read', () => {
    const newer = { id: 'a', color: 'red', tags: [{ name: 'x' }, { name: 'y', weight: 2 }] };
    expect(tolerate(note, newer)).toStrictEqual({
      success: true,
      data: { id: 'a', tags: [{ name: 'x' }, { name: 'y' }] },
    });
  });

  test('[TOLERA-BUS-U03] any other problem fails as before, even next to an unknown field', () => {
    const read = tolerate(note, { id: 7, color: 'red', tags: [] });
    expect(read.success).toBe(false);
    expect(read.error?.issues.map((issue) => issue.code)).toStrictEqual([
      'invalid_type',
      'unrecognized_keys',
    ]);
  });

  test('[TOLERA-BUS-U04] a reading without generated code (jitless, as in the window) reads the same', () => {
    const newer = { id: 'a', color: 'red', tags: [{ name: 'y', weight: 2 }] };
    expect(tolerate(note, newer, { jitless: true })).toStrictEqual({
      success: true,
      data: { id: 'a', tags: [{ name: 'y' }] },
    });
  });
});
