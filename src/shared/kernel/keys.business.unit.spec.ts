import { describe, expect, test } from 'vitest';
import { keystrokeOf } from './keys';

describe('keystrokeOf', () => {
  test('[KEYS-BUS-U01] a named key has its code and the text it writes (Enter writes a return)', () => {
    expect(keystrokeOf('Enter')).toStrictEqual({
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      modifiers: 0,
      text: '\r',
    });
    expect(keystrokeOf('esc')).toStrictEqual({
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      modifiers: 0,
    });
    expect(keystrokeOf('ArrowDown')).toStrictEqual({
      key: 'ArrowDown',
      code: 'ArrowDown',
      keyCode: 40,
      modifiers: 0,
    });
    expect(keystrokeOf('F5')).toStrictEqual({ key: 'F5', code: 'F5', keyCode: 116, modifiers: 0 });
  });

  test('[KEYS-BUS-U02] a letter, a digit or a symbol writes itself; with Shift the letter is upper case', () => {
    expect(keystrokeOf('a')).toStrictEqual({
      key: 'a',
      code: 'KeyA',
      keyCode: 65,
      modifiers: 0,
      text: 'a',
    });
    expect(keystrokeOf('shift+a')).toStrictEqual({
      key: 'A',
      code: 'KeyA',
      keyCode: 65,
      modifiers: 8,
      text: 'A',
    });
    expect(keystrokeOf('7')).toStrictEqual({
      key: '7',
      code: 'Digit7',
      keyCode: 55,
      modifiers: 0,
      text: '7',
    });
    expect(keystrokeOf('/')).toStrictEqual({
      key: '/',
      code: '',
      keyCode: 0,
      modifiers: 0,
      text: '/',
    });
  });

  test('[KEYS-BUS-U03] with Ctrl, Alt or Meta it is a shortcut: the modifiers add up and nothing is written', () => {
    expect(keystrokeOf('Ctrl+Shift+K')).toStrictEqual({
      key: 'K',
      code: 'KeyK',
      keyCode: 75,
      modifiers: 10,
    });
    expect(keystrokeOf('cmd+alt+Enter')).toStrictEqual({
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      modifiers: 5,
    });
    expect(keystrokeOf('ctrl++')).toStrictEqual({ key: '+', code: '', keyCode: 0, modifiers: 2 });
    expect(keystrokeOf('+')).toStrictEqual({
      key: '+',
      code: '',
      keyCode: 0,
      modifiers: 0,
      text: '+',
    });
  });

  test('[KEYS-BUS-U04] an unknown key, an unknown modifier or nothing is no keystroke', () => {
    expect(keystrokeOf('')).toBe(undefined);
    expect(keystrokeOf('hyper+a')).toBe(undefined);
    expect(keystrokeOf('ctrl+banana')).toBe(undefined);
    expect(keystrokeOf('F13')).toBe(undefined);
  });
});
