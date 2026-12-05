import { describe, expect, test } from 'vitest';
import { pieceOf } from './cursor';

describe('pieceOf', () => {
  test('[CURSOR-BUS-U01] without a cursor, all that is kept, starting after what was dropped', () => {
    expect(pieceOf('abcdef', 10)).toStrictEqual({ text: 'abcdef', start: 10, next: 16 });
  });

  test('[CURSOR-BUS-U02] with a cursor, only what came after it; at the end, nothing', () => {
    expect(pieceOf('abcdef', 10, 13)).toStrictEqual({ text: 'def', start: 13, next: 16 });
    expect(pieceOf('abcdef', 10, 16)).toStrictEqual({ text: '', start: 16, next: 16 });
    expect(pieceOf('abcdef', 10, 40)).toStrictEqual({ text: '', start: 16, next: 16 });
  });

  test('[CURSOR-BUS-U03] a cursor before what is kept starts at what is kept (the reader sees another start and redraws)', () => {
    expect(pieceOf('abcdef', 10, 4)).toStrictEqual({ text: 'abcdef', start: 10, next: 16 });
  });
});
