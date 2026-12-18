import { act, cleanup, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, test } from 'vitest';
import { useDictation } from './use-dictation.hook';

afterEach(cleanup);

/** A caixa com o texto dado, ditando no chat dado: o texto que ela mostra e o ditado. */
function box(initial: string, chat = 'chat-1') {
  return renderHook(
    ({ scope }) => {
      const [text, setText] = useState(initial);
      return { text, dictation: useDictation(text, setText, scope) };
    },
    { initialProps: { scope: chat } },
  );
}

describe('useDictation', () => {
  test('[USEDIC-BUS-U01] with the caret in the middle, the text goes there and the text before and after stays', () => {
    const { result } = box('Bom dia');
    act(() => result.current.dictation.caret(3));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.partial('olá'));
    const partial = result.current.text;
    act(() => result.current.dictation.finish('olá mundo'));
    expect([partial, result.current.text]).toStrictEqual(['Bom olá dia', 'Bom olá mundo dia']);
  });

  test('[USEDIC-BUS-U02] with the caret at the start, the text goes before everything', () => {
    const { result } = box('dia');
    act(() => result.current.dictation.caret(0));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('Bom'));
    expect(result.current.text).toBe('Bom dia');
  });

  test('[USEDIC-BUS-U03] with the caret at the end, the text goes after everything', () => {
    const { result } = box('Bom');
    act(() => result.current.dictation.caret(3));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('dia'));
    expect(result.current.text).toBe('Bom dia');
  });

  test('[USEDIC-BUS-U04] with no caret known, the text goes at the end', () => {
    const { result } = box('Bom');
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('dia'));
    expect(result.current.text).toBe('Bom dia');
  });

  test('[USEDIC-BUS-U05] a caret past the text counts as the end of it', () => {
    const { result } = box('Bom');
    act(() => result.current.dictation.caret(40));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('dia'));
    expect(result.current.text).toBe('Bom dia');
  });

  test('[USEDIC-BUS-U06] a selection is not replaced: the text goes after its end', () => {
    const { result } = box('Bom dia');
    act(() => result.current.dictation.caret(7));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('a todos'));
    expect(result.current.text).toBe('Bom dia a todos');
  });

  test('[USEDIC-BUS-U07] puts a space next to the dictated text only where the neighbor is not blank', () => {
    const spaced = box('Oi tchau');
    const blank = box('Oi \n tchau');
    act(() => spaced.result.current.dictation.caret(2));
    act(() => blank.result.current.dictation.caret(3));
    act(() => spaced.result.current.dictation.start());
    act(() => blank.result.current.dictation.start());
    act(() => spaced.result.current.dictation.finish('olá'));
    act(() => blank.result.current.dictation.finish('olá'));
    expect([spaced.result.current.text, blank.result.current.text]).toStrictEqual([
      'Oi olá tchau',
      'Oi olá\n tchau',
    ]);
  });

  test('[USEDIC-BUS-U08] each partial takes the place of the one before, without repeating it', () => {
    const { result } = box('Bom dia');
    act(() => result.current.dictation.caret(3));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.partial('olá'));
    const first = result.current.text;
    act(() => result.current.dictation.partial('olá a todos'));
    expect([first, result.current.text, result.current.dictation.dictating]).toStrictEqual([
      'Bom olá dia',
      'Bom olá a todos dia',
      true,
    ]);
  });

  test('[USEDIC-BUS-U09] the final text is the same with or without partials before it', () => {
    const heard = box('Bom dia');
    const silent = box('Bom dia');
    act(() => heard.result.current.dictation.caret(3));
    act(() => silent.result.current.dictation.caret(3));
    act(() => heard.result.current.dictation.start());
    act(() => silent.result.current.dictation.start());
    act(() => heard.result.current.dictation.partial('olá'));
    act(() => heard.result.current.dictation.partial('olá a'));
    act(() => heard.result.current.dictation.finish('olá a todos'));
    act(() => silent.result.current.dictation.finish('olá a todos'));
    expect([
      heard.result.current.text,
      silent.result.current.text,
      heard.result.current.dictation.dictating,
    ]).toStrictEqual(['Bom olá a todos dia', 'Bom olá a todos dia', false]);
  });

  test('[USEDIC-BUS-U10] an empty final text, a failure and a cancel give back the box as it was', () => {
    const empty = box('Bom dia');
    const failed = box('Bom dia');
    act(() => empty.result.current.dictation.caret(3));
    act(() => failed.result.current.dictation.caret(3));
    act(() => empty.result.current.dictation.start());
    act(() => failed.result.current.dictation.start());
    act(() => empty.result.current.dictation.partial(''));
    const blank = empty.result.current.text;
    act(() => failed.result.current.dictation.partial('olá'));
    act(() => empty.result.current.dictation.finish(''));
    act(() => failed.result.current.dictation.undo());
    expect([
      blank,
      empty.result.current.text,
      failed.result.current.text,
      failed.result.current.dictation.dictating,
    ]).toStrictEqual(['Bom dia', 'Bom dia', 'Bom dia', false]);
  });

  test('[USEDIC-BUS-U11] outside a dictation, partials, final texts and undoing change nothing', () => {
    const { result } = box('Bom dia');
    act(() => result.current.dictation.partial('olá'));
    act(() => result.current.dictation.finish('olá'));
    act(() => result.current.dictation.undo());
    expect([result.current.text, result.current.dictation.dictating]).toStrictEqual([
      'Bom dia',
      false,
    ]);
  });

  test('[USEDIC-BUS-U12] another chat in the middle of a dictation gives back the box as it was', () => {
    const { result, rerender } = box('Bom dia');
    act(() => result.current.dictation.caret(3));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.partial('olá'));
    rerender({ scope: 'chat-2' });
    act(() => result.current.dictation.partial('olá a todos'));
    expect([result.current.text, result.current.dictation.dictating]).toStrictEqual([
      'Bom dia',
      false,
    ]);
  });

  test('[USEDIC-BUS-U13] after a dictation, the caret it knew is forgotten (the box moved it to the end)', () => {
    const { result } = box('Bom dia');
    act(() => result.current.dictation.caret(3));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('olá'));
    act(() => result.current.dictation.start());
    act(() => result.current.dictation.finish('a todos'));
    expect(result.current.text).toBe('Bom olá dia a todos');
  });

  test('[USEDIC-BUS-U14] a failed text restored during the dictation goes in front right away, and stays in the final text, after undoing and in another chat', () => {
    const finished = box('Oi tchau');
    act(() => finished.result.current.dictation.caret(2));
    act(() => finished.result.current.dictation.start());
    act(() => finished.result.current.dictation.partial('olá'));
    act(() => finished.result.current.dictation.restore('Bom dia'));
    const now = [finished.result.current.text, finished.result.current.dictation.heard];
    act(() => finished.result.current.dictation.partial('olá a todos'));
    const next = finished.result.current.text;
    act(() => finished.result.current.dictation.finish('olá mundo'));
    const undone = box('');
    act(() => undone.result.current.dictation.start());
    act(() => undone.result.current.dictation.partial('olá'));
    act(() => undone.result.current.dictation.restore('Bom dia'));
    act(() => undone.result.current.dictation.undo());
    const moved = box('');
    act(() => moved.result.current.dictation.start());
    act(() => moved.result.current.dictation.restore('Bom dia'));
    moved.rerender({ scope: 'chat-2' });
    expect([
      now,
      next,
      finished.result.current.text,
      undone.result.current.text,
      moved.result.current.text,
      moved.result.current.dictation.dictating,
    ]).toStrictEqual([
      ['Bom dia\nOi olá tchau', { start: 11, end: 14 }],
      'Bom dia\nOi olá a todos tchau',
      'Bom dia\nOi olá mundo tchau',
      'Bom dia',
      'Bom dia',
      false,
    ]);
  });

  test('[USEDIC-BUS-U15] a failed text restored with no dictation fills an empty box, and goes in front of the text in it with a line break', () => {
    const empty = box('');
    const written = box('olá');
    act(() => empty.result.current.dictation.restore('Bom dia'));
    act(() => written.result.current.dictation.restore('Bom dia'));
    expect([empty.result.current.text, written.result.current.text]).toStrictEqual([
      'Bom dia',
      'Bom dia\nolá',
    ]);
  });

  test('[USEDIC-BUS-U16] tells where the text heard is in the box: empty before the first partial, with the caret at the start, in the middle and at the end, and nowhere outside a dictation', () => {
    const middle = box('Bom dia');
    const first = box('dia');
    const last = box('Bom');
    const outside = middle.result.current.dictation.heard;
    act(() => middle.result.current.dictation.caret(3));
    act(() => first.result.current.dictation.caret(0));
    act(() => last.result.current.dictation.caret(3));
    act(() => middle.result.current.dictation.start());
    act(() => first.result.current.dictation.start());
    act(() => last.result.current.dictation.start());
    const empty = middle.result.current.dictation.heard;
    act(() => middle.result.current.dictation.partial('olá'));
    act(() => first.result.current.dictation.partial('Bom'));
    act(() => last.result.current.dictation.partial('dia'));
    const heard = [
      middle.result.current.dictation.heard,
      first.result.current.dictation.heard,
      last.result.current.dictation.heard,
    ];
    act(() => middle.result.current.dictation.finish('olá'));
    expect([outside, empty, heard, middle.result.current.dictation.heard]).toStrictEqual([
      undefined,
      { start: 3, end: 3 },
      [
        { start: 4, end: 7 },
        { start: 0, end: 3 },
        { start: 4, end: 7 },
      ],
      undefined,
    ]);
  });
});
