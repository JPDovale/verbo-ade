import { describe, expect, test } from 'vitest';
import { COLORS, plain } from './terminal';

const ESC = String.fromCharCode(27);

describe('terminal (kernel)', () => {
  test('[TERMKN-BUS-U01] the clean text of a terminal output, without colors, titles and carriage returns', () => {
    expect(plain(`${ESC}[32mok${ESC}[0m\r\n${ESC}]0;título\u0007linha\rfim`)).toBe(
      'ok\nlinha\nfim',
    );
  });

  test('[TERMKN-BUS-U02] what asks the tools to color their output without a terminal', () => {
    expect(COLORS).toStrictEqual({
      FORCE_COLOR: '1',
      CLICOLOR_FORCE: '1',
      COMPOSE_ANSI: 'always',
    });
  });
});
