import { describe, expect, test } from 'vitest';
import { parseEnv } from './dotenv';

describe('parseEnv', () => {
  test('[DOTENV-BUS-U01] reads one NAME=value per line, with or without export', () => {
    expect(parseEnv('NODE_ENV=test\nexport REDIS_HOST=127.0.0.1\n')).toStrictEqual({
      NODE_ENV: 'test',
      REDIS_HOST: '127.0.0.1',
    });
  });

  test('[DOTENV-BUS-U02] leaves out blank lines, comments and lines that are not assignments', () => {
    expect(parseEnv('# test values\n\n  \nnot a line\n=x\n1A=b\nA=1')).toStrictEqual({ A: '1' });
  });

  test('[DOTENV-BUS-U03] an unquoted value is trimmed and ends at a comment', () => {
    expect(parseEnv('A =  value with spaces  # why\nB=a#b')).toStrictEqual({
      A: 'value with spaces',
      B: 'a#b',
    });
  });

  test('[DOTENV-BUS-U04] a single-quoted value stays as it is, with $ and backslashes', () => {
    expect(parseEnv(String.raw`A='{"esModuleInterop":true} \n $PORT' # note`)).toStrictEqual({
      A: String.raw`{"esModuleInterop":true} \n $PORT`,
    });
  });

  test('[DOTENV-BUS-U05] a double-quoted value takes \\n, \\t, \\" and \\\\', () => {
    expect(parseEnv(String.raw`A="line\nnext\t\"q\" \\ \x"`)).toStrictEqual({
      A: 'line\nnext\t"q" \\ \\x',
    });
  });

  test('[DOTENV-BUS-U06] an empty value is an empty text, and a repeated name keeps the last', () => {
    expect(parseEnv('A=\nB=1\r\nB=2')).toStrictEqual({ A: '', B: '2' });
  });

  test('[DOTENV-BUS-U07] a quote that never closes takes the rest of the line', () => {
    expect(parseEnv('A="open\nB=\'x')).toStrictEqual({ A: 'open', B: 'x' });
  });
});
