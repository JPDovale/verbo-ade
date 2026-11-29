import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useImages } from './use-images.hook';

function at(second: number): string {
  return `2026-11-26T10:00:0${String(second)}.000Z`;
}

describe('useImages', () => {
  test('[USEIMA-BUS-U01] every picture of the conversations, sent, produced or shown in a text, in the order it appeared and once each', () => {
    const lead: ChatEvent[] = [
      { type: 'user', at: at(1), text: 'Veja', images: ['attachments/enviada.png'] },
      {
        type: 'text',
        at: at(4),
        text: 'Antes ![a](attachments/texto.png) e ![de fora](https://x.dev/a.png) e ![de novo](attachments/texto.png)',
      },
      { type: 'tool', at: at(5), call: 'a', name: 'command', input: 'ls' },
    ];
    const member: ChatEvent[] = [{ type: 'image', at: at(2), path: 'attachments/tela.png' }];
    const histories = [
      { chat: { id: 'lider' }, events: lead },
      { chat: { id: 'autor' }, events: member },
    ];
    const { result } = renderHook(() => useImages(histories));
    expect(result.current).toStrictEqual([
      { chat: 'lider', path: 'attachments/enviada.png' },
      { chat: 'autor', path: 'attachments/tela.png' },
      { chat: 'lider', path: 'attachments/texto.png' },
    ]);
  });
});
