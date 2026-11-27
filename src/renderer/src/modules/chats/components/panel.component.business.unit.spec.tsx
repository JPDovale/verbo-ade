import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useState } from 'react';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { PanelComponent } from './panel.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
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

/**
 * A janela de chat como a seção a usa: a biblioteca de verdade e a janela, que passa a mostrar o chat
 * que nasce; `closes` anota cada vez que ela pede para fechar.
 */
function Harness({
  start,
  closes = [],
  onConnect = () => {},
  crew = { agents: [], rooms: [] },
}: {
  readonly start?: string;
  readonly closes?: string[];
  readonly onConnect?: () => void;
  readonly crew?: Crew;
}) {
  const library = useLibrary();
  const [chat, setChat] = useState(start);
  return (
    <PanelComponent
      crew={crew}
      library={library}
      onConnect={onConnect}
      tile={{
        chat,
        close: () => closes.push('close'),
        toggleMaximize: () => {},
        maximized: false,
        moves: undefined,
        opened: setChat,
      }}
    />
  );
}

describe('PanelComponent (chats)', () => {
  test('[CHPANC-BUS-U01] opens on a new chat in the first model and account, chosen inside the box; the first message creates the chat, sends it and opens it', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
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
    const { container } = render(<Harness />);
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('New chat');
    expect(view.getByRole('button', { name: 'Close' }).tagName).toBe('BUTTON');
    expect((await view.findByRole('button', { name: 'Model' })).textContent).toBe('Opus 5.5');
    expect(view.queryByRole('button', { name: 'Account' })).toBe(null);
    answers['chats:list'] = ok({ chats: [hello], invalid: [] });
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Oi' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('P');
    await waitFor(() => expect(view.getByRole('banner').textContent).toBe('Oláclaude-opus-5-5'));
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

  test('[CHPANC-BUS-U02] a chat window shows its history; deleting the chat closes the window', async () => {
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
      'settings:composer': ok({}),
    };
    const calls = mainAnswering(answers);
    const closes: string[] = [];
    const { container } = render(<Harness closes={closes} start="ola" />);
    const view = within(container);
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('P');
    answers['chats:list'] = ok({ chats: [], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Delete chat' }));
    await waitFor(() => expect(closes).toStrictEqual(['close']));
    expect(calls.filter((call) => call.channel === 'chats:remove')).toStrictEqual([
      { channel: 'chats:remove', input: { id: 'ola' } },
    ]);
  });

  test('[CHPANC-BUS-U03] with no account connected, the new chat is only a welcome that leads to the connections, with no box', async () => {
    mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [] }),
      'connections:list': ok({ connections: [] }),
      'settings:composer': ok({}),
      'chats:history': ok({ chat: hello, events: [asked], connection: null, running: false }),
    });
    const connects: string[] = [];
    const { container } = render(<Harness onConnect={() => connects.push('connect')} />);
    const view = within(container);
    expect(view.queryByRole('navigation')).toBe(null);
    fireEvent.click(await view.findByRole('button', { name: 'Connect a provider' }));
    expect(connects).toStrictEqual(['connect']);
    expect(view.queryByRole('textbox')).toBe(null);
    expect(view.queryByRole('button', { name: 'Send' })).toBe(null);
  });

  test('[CHPANC-BUS-U04] says when the chats could not be read, or a chat could not be opened', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': fail({ code: 'io-failed', message: 'sem permissão' }),
      'connections:list': ok({ connections: [] }),
      'settings:composer': ok({}),
    };
    mainAnswering(answers);
    const first = render(<Harness />);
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
    const second = render(<Harness start="ola" />);
    const view = within(second.container);
    expect((await view.findByText('This chat has no account on this machine.')).tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
    second.unmount();
    answers['chats:history'] = fail({ code: 'not-found', message: 'não existe' });
    const { container } = render(<Harness start="ola" />);
    expect((await within(container).findByText('Could not read this chat.')).tagName).toBe('P');
  });

  test('[CHPANC-BUS-U05] a request of the turn takes the place of the box, and the answer goes to the main process', async () => {
    const ask = { kind: 'permission', tool: 'Bash', input: 'npm test' } as const;
    const calls = mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:history': ok({
        chat: hello,
        events: [asked],
        connection: 'claude-code-pessoal',
        running: true,
        partial: null,
        pending: { id: 'ask-1', ask },
      }),
      'chats:answer': ok({ id: 'ola', answered: true }),
      'settings:composer': ok({}),
    });
    const { container } = render(<Harness start="ola" />);
    const view = within(container);
    expect((await view.findByText('Allow Bash?')).tagName).toBe('SPAN');
    expect(view.queryByLabelText('Message')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'chats:answer')).toStrictEqual([
        {
          channel: 'chats:answer',
          input: { id: 'ola', ask: 'ask-1', answer: { kind: 'permission', decision: 'allow' } },
        },
      ]),
    );
  });

  test("[CHPANC-BUS-U06] a new chat can talk with an agent: its model is the agent's, and the first message calls the conversation", async () => {
    document.documentElement.lang = 'en';
    const revisor = {
      slug: 'revisor',
      name: 'Revisor',
      description: '',
      runtime: { ...hello.runtime, allowedTools: [], disallowedTools: [] },
      systemPrompt: '',
    };
    const called = { ...hello, subject: { kind: 'agent', slug: 'revisor' } } as const;
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'chats:call': ok(called),
      'chats:send': ok({ id: 'ola', ok: true }),
      'chats:history': ok({
        chat: called,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<Harness crew={{ agents: [revisor], rooms: [] }} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Talk with' }));
    fireEvent.click(view.getByRole('button', { name: 'Agents' }));
    fireEvent.click(view.getByText('Revisor'));
    expect(view.getByRole('button', { name: 'Talk with' }).textContent).toBe('Revisor');
    expect(view.queryByRole('button', { name: 'Model' })).toBe(null);
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Oi' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('P');
    expect(calls.filter((call) => call.channel.startsWith('chats:c'))).toStrictEqual([
      { channel: 'chats:call', input: { subject: { kind: 'agent', slug: 'revisor' } } },
    ]);
  });
});
