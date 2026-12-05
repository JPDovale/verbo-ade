import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

const command = { id: 'a', command: 'vitest', cwd: '/work', since: '2026-12-05T10:00:00.000Z' };
const lane = { running: [command], waiting: [command, command] };

describe('useWording', () => {
  test('[CMUSWD-BUS-U01] speaks the language of the interface, with the name of the project and the counts of the queue', () => {
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording());
    expect([pt.result.current.of('loja'), pt.result.current.line(lane)]).toStrictEqual([
      'Fila de comandos de loja',
      '1 rodando, 2 esperando',
    ]);
    pt.unmount();
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording());
    expect([en.result.current.of('shop'), en.result.current.line(lane)]).toStrictEqual([
      'Command queue of shop',
      '1 running, 2 waiting',
    ]);
    en.unmount();
  });
});
