import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { PanelComponent } from './panel.component';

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

const personal = {
  id: 'claude-code-pessoal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const hello = {
  id: 'ola',
  title: 'Olá',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  createdAt: '2026-11-26T10:00:00.000Z',
} as const;
const at = '2026-11-26T10:00:01.000Z';
const asked = { type: 'user', at, text: 'Oi', images: [] } as const;
const replied = { type: 'text', at, text: 'Olá! Como posso ajudar?' } as const;

describe('PanelComponent (chats)', () => {
  test('[CHPANC-BUS-U01] opens on a new chat in the first account; the first message creates the chat, sends it and opens it', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:create': ok(hello),
      'chats:send': ok({ id: 'ola', ok: true }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<PanelComponent collapsed={false} onConnect={() => {}} />);
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('New chat');
    expect((await view.findByRole('button', { name: 'Account' })).textContent).toBe('Pessoal');
    answers['chats:list'] = ok({ chats: [hello], invalid: [] });
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Oi' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('DIV');
    await waitFor(() => expect(view.getByRole('banner').textContent).toBe('Oláclaude-opus-5-5'));
    expect(view.getByRole('button', { name: 'Olá' }).getAttribute('aria-current')).toBe('page');
    expect(calls.filter((call) => call.channel.startsWith('chats:c'))).toStrictEqual([
      {
        channel: 'chats:create',
        input: { connection: 'claude-code-pessoal', runtime: hello.runtime },
      },
    ]);
    expect(calls.filter((call) => call.channel === 'chats:send')).toStrictEqual([
      { channel: 'chats:send', input: { id: 'ola', text: 'Oi', images: [] } },
    ]);
  });

  test('[CHPANC-BUS-U02] opening a chat shows its history; deleting it goes back to a new chat', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
      'chats:remove': ok({ id: 'ola' }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<PanelComponent collapsed={false} onConnect={() => {}} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Olá' }));
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('DIV');
    answers['chats:list'] = ok({ chats: [], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Delete chat' }));
    await waitFor(() => expect(view.getByRole('banner').textContent).toBe('New chat'));
    expect(calls.filter((call) => call.channel === 'chats:remove')).toStrictEqual([
      { channel: 'chats:remove', input: { id: 'ola' } },
    ]);
  });

  test('[CHPANC-BUS-U03] with no account connected, the new chat offers to connect one and cannot send', async () => {
    mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [] }),
      'connections:list': ok({ connections: [] }),
      'chats:history': ok({ chat: hello, events: [asked], connection: null, running: false }),
    });
    const { container } = render(<PanelComponent collapsed onConnect={() => {}} />);
    const view = within(container);
    expect(view.queryByRole('navigation')).toBe(null);
    expect((await view.findByRole('button', { name: 'Model' })).textContent).toBe(
      'No account connected',
    );
    expect(view.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
  });

  test('[CHPANC-BUS-U04] says when the chats could not be read, or a chat could not be opened', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': fail({ code: 'io-failed', message: 'sem permissão' }),
      'connections:list': ok({ connections: [] }),
    };
    mainAnswering(answers);
    const first = render(<PanelComponent collapsed={false} onConnect={() => {}} />);
    expect((await within(first.container).findByText('Could not read the chats.')).tagName).toBe(
      'P',
    );
    first.unmount();
    answers['chats:list'] = ok({ chats: [hello], invalid: [] });
    answers['chats:history'] = ok({
      chat: hello,
      events: [asked],
      connection: null,
      running: false,
    });
    const { container } = render(<PanelComponent collapsed={false} onConnect={() => {}} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Olá' }));
    expect((await view.findByText('This chat has no account on this machine.')).tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
    answers['chats:history'] = fail({ code: 'not-found', message: 'não existe' });
    fireEvent.click(view.getByRole('button', { name: 'New chat' }));
    fireEvent.click(view.getByRole('button', { name: 'Olá' }));
    expect((await view.findByText('Could not read this chat.')).tagName).toBe('P');
  });
});
