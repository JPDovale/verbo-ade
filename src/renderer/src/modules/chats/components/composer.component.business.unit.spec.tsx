import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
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

/** Quem recebe as mensagens e só responde quando a spec recusa: o envio fica no meio até lá. */
function pending(): {
  onSend: (message: Message) => Promise<AppError | undefined>;
  refuse: (error: AppError) => void;
} {
  const answers: ((error: AppError) => void)[] = [];
  return {
    onSend: () =>
      new Promise((resolve) => {
        answers.push(resolve);
      }),
    refuse: (error) => answers.forEach((answer) => answer(error)),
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

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A gravação que o ditado começa. */
const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 0,
  status: 'recording',
  text: '',
  error: null,
} as const;

/** Um nó do áudio do navegador, que liga e desliga sem fazer nada. */
class FakeNode {
  connect(): void {}
  disconnect(): void {}
}

/** Um analisador que não ouve nada. */
class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  getFloatTimeDomainData(): void {}
}

/** Um contexto de áudio na taxa do modelo, sem som nenhum. */
class FakeContext {
  readonly sampleRate = 16_000;
  readonly destination = new FakeNode();
  createMediaStreamSource(): FakeNode {
    return new FakeNode();
  }
  createScriptProcessor(): FakeNode {
    return new FakeNode();
  }
  createAnalyser(): FakeAnalyser {
    return new FakeAnalyser();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
}

/**
 * O ditado pronto: o modelo de fala baixado, o microfone abrindo como a spec diz (por padrão, abre)
 * e o servidor respondendo o resto como a spec diz. Devolve os canais chamados.
 */
function dictation(
  answers: Record<string, unknown>,
  open: () => Promise<unknown> = () => Promise.resolve({ getTracks: () => [] }),
): string[] {
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeContext });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: open },
  });
  const all: Record<string, unknown> = {
    'transcription:model': ok({
      name: 'Parakeet',
      status: 'ready',
      received: 1,
      total: 1,
      error: null,
    }),
    'transcription:start': ok(RECORDING),
    'transcription:cancel': ok({ ...RECORDING, status: 'interrupted' }),
    ...answers,
  };
  const calls: string[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return Promise.resolve(all[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

/** Escreve o texto na caixa e põe o cursor na posição dada. */
function typed(field: HTMLTextAreaElement, text: string, caret: number): void {
  fireEvent.change(field, { target: { value: text } });
  field.setSelectionRange(caret, caret);
  fireEvent.select(field);
}

/** O microfone da caixa, depois de o modelo de fala responder. */
const DICTATE = 'Dictate (records and transcribes on this machine)';

/** Aperta um botão da caixa pelo nome. */
async function press(container: HTMLElement, name: string): Promise<void> {
  await act(async () => {
    fireEvent.click(within(container).getByRole('button', { name }));
    await Promise.resolve();
  });
}

/** Aperta o microfone (com o modelo de fala já conferido) e espera a gravação começar. */
async function record(container: HTMLElement): Promise<void> {
  await press(container, DICTATE);
  await within(container).findByRole('button', { name: 'Stop and transcribe' });
}

/** O texto que o servidor já ouviu da gravação, como ele avisa. */
function heard(text: string): void {
  act(() => bus.emit(transcriptionEvents.heard.channel, { id: 'rec-t1', text }));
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

  test('[CHCMPC-BUS-U08] while dictating, the box is read only and sends nothing; only the text heard shows muted at the caret, the rest keeps its color; the final text takes its place and the box unlocks', async () => {
    document.documentElement.lang = 'en';
    dictation({
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: 'olá mundo' }),
    });
    const { sent, onSend } = receiver();
    const { container } = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const view = within(container);
    const field = view.getByLabelText<HTMLTextAreaElement>('Message');
    typed(field, 'Bom dia', 3);
    await act(() => Promise.resolve());
    await record(container);
    heard('olá');
    fireEvent.change(field, { target: { value: 'Outra coisa' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    const layer = field.previousElementSibling;
    const during = [
      field.value,
      field.hasAttribute('readonly'),
      field.className.startsWith('w-full min-w-0 text-sm text-transparent caret-text '),
      layer?.className.endsWith(' text-text px-1 py-1'),
      Array.from(layer?.childNodes ?? [], (node) => [node.textContent, node.nodeName]),
      layer?.querySelector('span')?.className,
      view.getByRole('button', { name: 'Send' }).hasAttribute('disabled'),
      sent,
    ];
    await press(container, 'Stop and transcribe');
    await waitFor(() => expect(field.value).toBe('Bom olá mundo dia'));
    expect(during).toStrictEqual([
      'Bom olá dia',
      true,
      true,
      true,
      [
        ['Bom ', '#text'],
        ['olá', 'SPAN'],
        [' dia', '#text'],
        ['\u200b', '#text'],
      ],
      'text-muted',
      true,
      [],
    ]);
    expect([
      field.value,
      field.hasAttribute('readonly'),
      field.className.startsWith('w-full min-w-0 text-sm text-text '),
      field.previousElementSibling,
      view.getByRole('button', { name: 'Send' }).hasAttribute('disabled'),
    ]).toStrictEqual(['Bom olá mundo dia', false, true, null, false]);
  });

  test('[CHCMPC-BUS-U09] cancelling the dictation takes the text heard out and unlocks the box, with the text before and after intact', async () => {
    document.documentElement.lang = 'en';
    const calls = dictation({});
    const { onSend } = receiver();
    const { container } = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const field = within(container).getByLabelText<HTMLTextAreaElement>('Message');
    typed(field, 'Bom dia', 3);
    await act(() => Promise.resolve());
    await record(container);
    heard('olá');
    const partial = field.value;
    await press(container, 'Cancel dictation (the recording stays in Settings → Transcription)');
    await waitFor(() => expect(calls.at(-1)).toBe('transcription:cancel'));
    heard('olá a todos');
    expect([
      partial,
      field.value,
      field.hasAttribute('readonly'),
      container.textContent,
    ]).toStrictEqual(['Bom olá dia', 'Bom dia', false, 'Bom dia']);
    expect(calls).toStrictEqual([
      'transcription:model',
      'transcription:tuning',
      'transcription:start',
      'transcription:cancel',
    ]);
  });

  test('[CHCMPC-BUS-U10] another chat open in the middle of a dictation takes the text heard out and cancels the recording', async () => {
    document.documentElement.lang = 'en';
    const calls = dictation({});
    const { onSend } = receiver();
    const { container, rerender } = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const field = within(container).getByLabelText<HTMLTextAreaElement>('Message');
    typed(field, 'Bom dia', 3);
    await act(() => Promise.resolve());
    await record(container);
    heard('olá');
    rerender(
      <ComposerComponent
        chat="chat-2"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    await waitFor(() => expect(calls.at(-1)).toBe('transcription:cancel'));
    heard('olá a todos');
    expect([
      field.value,
      field.hasAttribute('readonly'),
      within(container).getByRole('button', { name: DICTATE }).tagName,
      calls,
    ]).toStrictEqual([
      'Bom dia',
      false,
      'BUTTON',
      [
        'transcription:model',
        'transcription:tuning',
        'transcription:start',
        'transcription:model',
        'transcription:cancel',
      ],
    ]);
  });

  test('[CHCMPC-BUS-U11] with two boxes on screen (one in a hidden tab), only the one that started gets the text heard', async () => {
    document.documentElement.lang = 'en';
    dictation({});
    const { onSend } = receiver();
    const shown = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const hidden = render(
      <ComposerComponent
        chat="chat-2"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const first = within(shown.container).getByLabelText<HTMLTextAreaElement>('Message');
    const second = within(hidden.container).getByLabelText<HTMLTextAreaElement>('Message');
    typed(first, 'Bom dia', 3);
    typed(second, 'Outra', 5);
    await act(() => Promise.resolve());
    await record(hidden.container);
    heard('olá');
    expect([
      first.value,
      first.hasAttribute('readonly'),
      second.value,
      second.hasAttribute('readonly'),
    ]).toStrictEqual(['Bom dia', false, 'Outra olá', true]);
  });

  test('[CHCMPC-BUS-U12] a microphone that does not open unlocks the box as it was and says why', async () => {
    document.documentElement.lang = 'en';
    dictation({}, () => Promise.reject(new Error('Permission denied')));
    const { onSend } = receiver();
    const { container } = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const field = within(container).getByLabelText<HTMLTextAreaElement>('Message');
    typed(field, 'Bom dia', 3);
    await act(() => Promise.resolve());
    await press(container, DICTATE);
    const failure = await within(container).findByText('Permission denied');
    expect([field.value, field.hasAttribute('readonly'), failure.className]).toStrictEqual([
      'Bom dia',
      false,
      'text-xs text-danger',
    ]);
  });

  test('[CHCMPC-BUS-U13] a send that fails with a dictation started during it puts the failed text in front of the text heard, and it stays after stopping and after cancelling', async () => {
    document.documentElement.lang = 'en';
    dictation({
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: 'olá mundo' }),
    });
    const stopped = pending();
    const cancelled = pending();
    const first = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={stopped.onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const second = render(
      <ComposerComponent
        chat="chat-2"
        disabled={false}
        onSend={cancelled.onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const stopping = within(first.container).getByLabelText<HTMLTextAreaElement>('Message');
    const cancelling = within(second.container).getByLabelText<HTMLTextAreaElement>('Message');
    fireEvent.change(stopping, { target: { value: 'Bom dia' } });
    fireEvent.keyDown(stopping, { key: 'Enter' });
    fireEvent.change(cancelling, { target: { value: 'Boa noite' } });
    fireEvent.keyDown(cancelling, { key: 'Enter' });
    await act(() => Promise.resolve());
    await record(first.container);
    heard('olá');
    await act(async () => {
      stopped.refuse({ code: 'busy', message: 'Já há um turno rodando.' });
      await Promise.resolve();
    });
    const during = [
      stopping.value,
      stopping.previousElementSibling?.querySelector('span')?.textContent,
    ];
    await press(first.container, 'Stop and transcribe');
    await waitFor(() => expect(stopping.value).toBe('Bom dia\nolá mundo'));
    await record(second.container);
    heard('olá');
    await act(async () => {
      cancelled.refuse({ code: 'busy', message: 'Já há um turno rodando.' });
      await Promise.resolve();
    });
    const restored = cancelling.value;
    await press(
      second.container,
      'Cancel dictation (the recording stays in Settings → Transcription)',
    );
    expect([during, restored, cancelling.value, cancelling.hasAttribute('readonly')]).toStrictEqual(
      [['Bom dia\nolá', 'olá'], 'Boa noite\nolá', 'Boa noite', false],
    );
  });

  test('[CHCMPC-BUS-U14] a dictation that ends before the send fails keeps the failed text in front of the final text', async () => {
    document.documentElement.lang = 'en';
    dictation({
      'transcription:transcribe': ok({ ...RECORDING, status: 'transcribed', text: 'olá mundo' }),
    });
    const sending = pending();
    const { container } = render(
      <ComposerComponent
        chat="chat-1"
        disabled={false}
        onSend={sending.onSend}
        onStop={() => {}}
        running={false}
      />,
    );
    const field = within(container).getByLabelText<HTMLTextAreaElement>('Message');
    fireEvent.change(field, { target: { value: 'Bom dia' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await act(() => Promise.resolve());
    await record(container);
    heard('olá');
    await press(container, 'Stop and transcribe');
    await waitFor(() => expect(field.value).toBe('olá mundo'));
    await act(async () => {
      sending.refuse({ code: 'busy', message: 'Já há um turno rodando.' });
      await Promise.resolve();
    });
    expect([field.value, field.hasAttribute('readonly')]).toStrictEqual([
      'Bom dia\nolá mundo',
      false,
    ]);
  });
});
