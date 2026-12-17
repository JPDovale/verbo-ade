import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import { fail, ok } from './result';
import { answerOf, tolerate } from './tolerant';

const note = z.strictObject({
  id: z.string(),
  tags: z.array(z.strictObject({ name: z.string() })),
});

const notesRead = { channel: 'notes:read', input: z.strictObject({}), output: note };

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

  test('[TOLERA-BUS-U05] the answer of an operation is read by its output, leaving out the fields it does not know; an error passes on as it came', () => {
    const newer = { id: 'a', color: 'red', tags: [{ name: 'y', weight: 2 }] };
    expect(answerOf(notesRead, ok(newer))).toStrictEqual({
      ok: true,
      value: { id: 'a', tags: [{ name: 'y' }] },
    });
    expect(answerOf(notesRead, fail({ code: 'offline', message: 'Fora do ar.' }))).toStrictEqual({
      ok: false,
      error: { code: 'offline', message: 'Fora do ar.' },
    });
  });

  test('[TOLERA-BUS-U06] an answer the output does not read is invalid-output, naming the channel', () => {
    expect(answerOf(notesRead, ok({ id: 1, tags: [] }))).toStrictEqual({
      ok: false,
      error: { code: 'invalid-output', message: 'notes:read: a resposta não se lê.' },
    });
  });
});
