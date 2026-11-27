import { describe, expect, test } from 'vitest';
import { parseArgs, stringOption } from './args.js';

describe('parseArgs', () => {
  test('[ARGS-BUS-U01] no words give no positionals and no options', () => {
    expect(parseArgs([])).toStrictEqual({ positionals: [], options: new Map() });
  });

  test('[ARGS-BUS-U02] loose words are positionals, in order', () => {
    expect(parseArgs(['structure', 'lint', '-x'])).toStrictEqual({
      positionals: ['structure', 'lint', '-x'],
      options: new Map(),
    });
  });

  test('[ARGS-BUS-U03] a flag without value is true and does not swallow the next word', () => {
    expect(parseArgs(['--accept-losses', 'sync'])).toStrictEqual({
      positionals: ['sync'],
      options: new Map([['accept-losses', true]]),
    });
  });

  test('[ARGS-BUS-U04] --base takes the next word as its value; other options do not', () => {
    expect(parseArgs(['--full', 'all', '--base', 'main', 'tests'])).toStrictEqual({
      positionals: ['all', 'tests'],
      options: new Map<string, string | true>([
        ['full', true],
        ['base', 'main'],
      ]),
    });
  });

  test('[ARGS-BUS-U05] an inline value after = wins, for any option', () => {
    expect(parseArgs(['--base=main', 'tests', '--accept-losses=yes'])).toStrictEqual({
      positionals: ['tests'],
      options: new Map([
        ['base', 'main'],
        ['accept-losses', 'yes'],
      ]),
    });
  });

  test('[ARGS-BUS-U06] a valued option at the end gets an empty value', () => {
    expect(parseArgs(['lint', '--base'])).toStrictEqual({
      positionals: ['lint'],
      options: new Map([['base', '']]),
    });
  });

  test('[ARGS-BUS-U07] an empty word is a positional', () => {
    expect(parseArgs(['', 'x'])).toStrictEqual({ positionals: ['', 'x'], options: new Map() });
  });
});

describe('stringOption', () => {
  test('[ARGS-BUS-U08] returns the text value of an option', () => {
    expect(stringOption(parseArgs(['--base', 'main']), 'base')).toBe('main');
  });

  test('[ARGS-BUS-U09] an empty value counts as absent', () => {
    expect(stringOption(parseArgs(['--base']), 'base')).toBeUndefined();
  });

  test('[ARGS-BUS-U10] a flag without value is not a text value', () => {
    expect(stringOption(parseArgs(['--accept-losses']), 'accept-losses')).toBeUndefined();
  });

  test('[ARGS-BUS-U11] a missing option is undefined', () => {
    expect(stringOption(parseArgs(['--base', 'main']), 'full')).toBeUndefined();
  });
});
