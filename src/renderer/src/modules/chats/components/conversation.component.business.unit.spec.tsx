import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { ConversationComponent } from './conversation.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const at = '2026-11-26T10:00:00.000Z';
const events: ChatEvent[] = [
  { type: 'user', at, text: 'Liste a pasta', images: [] },
  { type: 'reasoning', at, text: 'Vou rodar ls.' },
  { type: 'tool', at, call: 'c1', name: 'Bash', input: 'ls' },
  { type: 'result', at, call: 'c1', ok: true, summary: 'Saiu com 0.' },
  { type: 'text', at, text: 'A pasta está vazia.' },
  { type: 'error', at, message: 'A conta saiu.' },
  { type: 'end', at, ok: false },
];

describe('ConversationComponent', () => {
  test('[CHCONC-BUS-U01] shows the history in order, each tool with its result once, and not the end of a turn', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const { container } = render(
      <ConversationComponent chat="ola" events={events} running={false} />,
    );
    expect(container.textContent).toBe(
      'Liste a pastaVou rodar ls.BashlsSaiu com 0.A pasta está vazia.A conta saiu.',
    );
    const view = within(container);
    expect(view.getByText('Liste a pasta').className).toBe(
      'text-sm break-words whitespace-pre-wrap max-w-md self-end rounded-xl bg-surface px-3 py-2 text-text',
    );
    expect(view.getByText('Vou rodar ls.').className).toBe(
      'text-sm break-words whitespace-pre-wrap border-l border-line pl-3 text-faint italic',
    );
    expect(view.getByText('A conta saiu.').className).toBe(
      'text-sm break-words whitespace-pre-wrap text-danger',
    );
  });

  test('[CHCONC-BUS-U02] while running, says the assistant is working; a result with no tool shows alone', () => {
    mainAnswering({});
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[{ type: 'result', at, call: 'perdido', ok: false, summary: 'Falhou.' }]}
        running
      />,
    );
    expect(container.textContent).toBe('Falhou.Working…');
    expect(within(container).getByText('Falhou.').className).toBe('text-xs text-danger');
  });

  test('[CHCONC-BUS-U03] the images of a message and of the assistant are read from the chat folder', async () => {
    const calls = mainAnswering({
      'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'iVBO' }),
    });
    const { container } = render(
      <ConversationComponent
        chat="ola"
        events={[
          { type: 'user', at, text: '', images: ['attachments/a.png'] },
          { type: 'image', at, path: 'attachments/b.png' },
        ]}
        running={false}
      />,
    );
    const images = await within(container).findAllByRole('img');
    expect(images.map((image) => image.getAttribute('alt'))).toStrictEqual(['a.png', 'b.png']);
    expect(calls).toStrictEqual([
      { channel: 'chats:file', input: { id: 'ola', path: 'attachments/a.png' } },
      { channel: 'chats:file', input: { id: 'ola', path: 'attachments/b.png' } },
    ]);
  });
});
