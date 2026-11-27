import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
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
    expect(field.getAttribute('placeholder')).toBe('Ask anything… (Ctrl+Enter sends)');
    fireEvent.change(field, { target: { value: 'Oi' } });
    fireEvent.click(send);
    await waitFor(() => expect(sent).toStrictEqual([{ text: 'Oi', images: [] }]));
    expect(view.queryByDisplayValue('Oi')).toBe(null);
  });

  test('[CHCMPC-BUS-U02] Ctrl+Enter sends; a refusal shows its message', async () => {
    const { sent, onSend } = receiver({ code: 'busy', message: 'Já há um turno rodando.' });
    const { container } = render(
      <ComposerComponent disabled={false} onSend={onSend} onStop={() => {}} running={false} />,
    );
    const view = within(container);
    const field = view.getByLabelText('Message');
    fireEvent.change(field, { target: { value: 'De novo' } });
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    expect((await view.findByText('Já há um turno rodando.')).className).toBe(
      'text-xs text-danger',
    );
    expect(sent).toStrictEqual([{ text: 'De novo', images: [] }]);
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
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    expect(within(container).getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(sent).toStrictEqual([]);
  });

  test('[CHCMPC-BUS-U04] attached images join the message and can be taken out; other files are ignored', async () => {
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
    await view.findByText('a.png');
    fireEvent.click(view.getByRole('button', { name: 'Remove b.png' }));
    expect(view.queryByText('b.png')).toBe(null);
    expect(view.queryByText('notas.txt')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(sent).toStrictEqual([
        { text: '', images: [{ name: 'a.png', mediaType: 'image/png', data: 'b2k=' }] },
      ]),
    );
    expect(view.queryByText('a.png')).toBe(null);
  });
});
