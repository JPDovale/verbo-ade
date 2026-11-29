import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording', () => {
  test('[HTWRD-BUS-U01] the words of the terminal in each language', () => {
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording()).result.current;
    expect([
      en.title('main'),
      en.shell(2),
      en.closeShell(2),
      en.ended(1),
      en.ended(null),
    ]).toStrictEqual([
      'Terminal · main',
      'Terminal 2',
      'Close terminal 2',
      '[the shell exited with 1]',
      '[the shell exited]',
    ]);
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording()).result.current;
    expect([
      pt.title('main'),
      pt.shell(2),
      pt.closeShell(2),
      pt.ended(1),
      pt.ended(null),
    ]).toStrictEqual([
      'Terminal · main',
      'Terminal 2',
      'Fechar o terminal 2',
      '[o shell saiu com 1]',
      '[o shell saiu]',
    ]);
  });
});
