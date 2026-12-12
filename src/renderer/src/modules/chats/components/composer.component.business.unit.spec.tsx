import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok } from '../../../../../shared/kernel/result';
import type { Message } from '../hooks/use-conversation.hook';
import { ComposerComponent } from './composer.component';

/** Quem recebe as mensagens: anota cada uma e responde o erro dado (nenhum, por padrão). */
function receiver(error?: AppError): {
  sent: Message[];
  onSend: (message: Message) => Promise<AppError | undefined>;
} {
  const sent: Message[] = [];
  return {
    sent,
    onSend: (message) => {
      sent.push(message);
      return Promise.resolve(error);
    },
  };
}

/** O servidor só com o modelo de fala, ainda por baixar (o microfone da caixa pergunta por ele). */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, () =>
    Promise.resolve(
      ok({ name: 'Parakeet', status: 'missing', received: 0, total: 1, error: null }),
    ),
  );
});

describe('ComposerComponent', () => {
  test('[CHCMPC-BUS-U01] sending waits for a text; Send hands it over and empties the field', async () => {
    document.documentElement.lang = 'en';
    const { sent, onSend } = receiver();
    const { container } = render(
      <ComposerComponent disabled={false} onSend={onSend} onStop={() => {}} running={false} />,
    );
    const view = within(container);
    const send = view.getByRole('button', { name: 'Send' });
    expect(send.hasAttribute('disabled')).toBe(true);
    const field = view.getByLabelText('Message');
    expect(field.getAttribute('placeholder')).toBe(
      'Ask anything… (Enter sends, Ctrl+Enter breaks the line)',
    );
    fireEvent.change(field, { target: { value: 'Oi' } });
    fireEvent.click(send);
    await waitFor(() => expect(sent).toStrictEqual([{ text: 'Oi', images: [] }]));
    expect(view.queryByDisplayValue('Oi')).toBe(null);
  });

  test('[CHCMPC-BUS-U02] Enter sends; a refusal shows its message', async () => {
    const { sent, onSend } = receiver({ code: 'busy', message: 'Já há um turno rodando.' });
    const { container } = render(
      <ComposerComponent disabled={false} onSend={onSend} onStop={() => {}} running={false} />,
    );
    const view = within(container);
    const field = view.getByLabelText('Message');
    fireEvent.change(field, { target: { value: 'De novo' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect((await view.findByText('Já há um turno rodando.')).className).toBe(
      'text-xs text-danger',
    );
    expect(sent).toStrictEqual([{ text: 'De novo', images: [] }]);
  });

  test('[CHCMPC-BUS-U07] locked, the field takes no text; only disabled, it still does', () => {
    const { onSend } = receiver();
    const locked = render(
      <ComposerComponent disabled locked onSend={onSend} onStop={() => {}} running={false} />,
    );
    expect(within(locked.container).getByLabelText('Message').hasAttribute('disabled')).toBe(true);
    locked.unmount();
    const { container } = render(
      <ComposerComponent disabled onSend={onSend} onStop={() => {}} running={false} />,
    );
    expect(within(container).getByLabelText('Message').hasAttribute('disabled')).toBe(false);
  });

  test('[CHCMPC-BUS-U03] while running, Stop takes the place of Send; disabled, nothing goes', () => {
    const stopped: string[] = [];
    const { sent, onSend } = receiver();
    const running = render(
      <ComposerComponent
        disabled={false}
        onSend={onSend}
        onStop={() => stopped.push('stop')}
        running
      />,
    );
    const view = within(running.container);
    expect(view.queryByRole('button', { name: 'Send' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    expect(stopped).toStrictEqual(['stop']);
    running.unmount();
    const { container } = render(
      <ComposerComponent disabled onSend={onSend} onStop={() => {}} running={false} />,
    );
    const field = within(container).getByLabelText('Message');
    fireEvent.change(field, { target: { value: 'Oi' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(within(container).getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(sent).toStrictEqual([]);
  });

  test('[CHCMPC-BUS-U04] attached images show as thumbnails, join the message and can be taken out; other files are ignored', async () => {
    const { sent, onSend } = receiver();
    const { container } = render(
      <ComposerComponent disabled={false} onSend={onSend} onStop={() => {}} running={false} />,
    );
    const view = within(container);
    const picker = view.getByLabelText('Attach images');
    expect(picker.getAttribute('accept')).toBe('image/png,image/jpeg,image/gif,image/webp');
    fireEvent.change(picker, {
      target: {
        files: [
          new File(['oi'], 'a.png', { type: 'image/png' }),
          new File(['oi'], 'b.png', { type: 'image/png' }),
          new File(['oi'], 'notas.txt', { type: 'text/plain' }),
        ],
      },
    });
    expect((await view.findByAltText('a.png')).getAttribute('src')).toBe(
      'data:image/png;base64,b2k=',
    );
    fireEvent.click(view.getByRole('button', { name: 'Remove b.png' }));
    expect(view.queryByAltText('b.png')).toBe(null);
    expect(view.queryByAltText('notas.txt')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(sent).toStrictEqual([
        { text: '', images: [{ name: 'a.png', mediaType: 'image/png', data: 'b2k=' }] },
      ]),
    );
    expect(view.queryByAltText('a.png')).toBe(null);
  });

  test('[CHCMPC-BUS-U05] everything lives inside the box: the field, the + to attach, the given controls and Send', () => {
    const { container } = render(
      <ComposerComponent
        controls={<span>Opus 5.5</span>}
        disabled={false}
        onSend={receiver().onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const box = container.firstElementChild;
    expect(box?.className).toBe(
      'flex w-full min-w-0 flex-col gap-1.5 rounded-xl border border-line bg-chrome p-2 transition-colors focus-within:border-accent',
    );
    const view = within(container);
    expect(box?.contains(view.getByLabelText('Message'))).toBe(true);
    expect(box?.contains(view.getByText('Opus 5.5'))).toBe(true);
    expect(view.getByTitle('Attach images').querySelector('svg')?.getAttribute('data-icon')).toBe(
      'add',
    );
    expect(view.getByRole('button', { name: 'Send' }).className).toBe(
      'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-7 rounded-md bg-accent text-chrome hover:brightness-110',
    );
  });

  test('[CHCMPC-BUS-U06] while running, a message goes into the turn beside Stop; Enter sends it there, and one refused comes back to the field', async () => {
    document.documentElement.lang = 'en';
    const sending = receiver();
    const steering = receiver({ code: 'turn-ending', message: 'The turn was already ending.' });
    const { container } = render(
      <ComposerComponent
        disabled={false}
        onSend={sending.onSend}
        onSteer={steering.onSend}
        onStop={() => {}}
        running
      />,
    );
    const view = within(container);
    const steer = view.getByRole('button', {
      name: 'Send now, without waiting for the turn to end',
    });
    expect(steer.hasAttribute('disabled')).toBe(true);
    expect(view.getByRole('button', { name: 'Stop' }).tagName).toBe('BUTTON');
    const field = view.getByLabelText('Message');
    expect(field.getAttribute('placeholder')).toBe(
      'Add something while the agent works… (Enter sends now)',
    );
    fireEvent.change(field, { target: { value: 'Use o banco de testes' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await view.findByText('The turn was already ending.');
    expect(steering.sent).toStrictEqual([{ text: 'Use o banco de testes', images: [] }]);
    expect(sending.sent).toStrictEqual([]);
    expect(view.getByDisplayValue('Use o banco de testes')).toBe(field);
  });
});
