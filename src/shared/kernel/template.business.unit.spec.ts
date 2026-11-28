import { describe, expect, test } from 'vitest';
import { fill } from './template';

describe('fill', () => {
  test('[TEMPLA-BUS-U01] replaces ${NAME} and $NAME with the value of a given variable', () => {
    expect(fill('cd ${DIR} && echo $NAME', { DIR: '/tmp/app', NAME: 'ana' })).toBe(
      'cd /tmp/app && echo ana',
    );
  });

  test('[TEMPLA-BUS-U02] leaves the variables that were not given as they are', () => {
    expect(fill('$PORT ${HOST} $HOME ${PATH}', { PORT: '5173', HOST: 'localhost' })).toBe(
      '5173 localhost $HOME ${PATH}',
    );
  });

  test('[TEMPLA-BUS-U03] replaces every occurrence of the same variable', () => {
    expect(fill('$PORT:${PORT}:$PORT', { PORT: '3000' })).toBe('3000:3000:3000');
  });

  test('[TEMPLA-BUS-U04] a bare name takes every letter, digit and underscore after the $', () => {
    expect(fill('$PORT_2 $PORTx ${PORT}x', { PORT: '3000' })).toBe('$PORT_2 $PORTx 3000x');
  });

  test('[TEMPLA-BUS-U05] an empty value replaces the variable with nothing', () => {
    expect(fill('a${EMPTY}b $EMPTY', { EMPTY: '' })).toBe('ab ');
  });

  test('[TEMPLA-BUS-U06] what is not a variable name stays untouched', () => {
    expect(fill('$ $1 ${} ${1A} $$ cost: 5$', { A: 'x' })).toBe('$ $1 ${} ${1A} $$ cost: 5$');
  });

  test('[TEMPLA-BUS-U07] a text without variables comes back the same', () => {
    expect(fill('pnpm dev', { PORT: '3000' })).toBe('pnpm dev');
  });
});
