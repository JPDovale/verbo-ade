import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Conversation } from '../hooks/use-conversation.hook';
import type { Thread } from '../hooks/use-thread.hook';
import { OpenedComponent } from './opened.component';

const hello: Chat = {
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
};
const at = '2026-11-26T10:00:01.000Z';
const replied = { type: 'text', at, text: 'Olá! Como posso ajudar?' } as const;

const thread: Thread = {
  members: [],
  helpers: [],
  histories: [],
  caller: undefined,
  busy: false,
  asking: null,
  answer: () => Promise.resolve(),
  stop: () => Promise.resolve(),
};

/** Uma mudança que deu certo (nenhum erro). */
const DONE: Promise<undefined> = Promise.resolve(void 0);

/** A conversa do chat aberto no estado dado. */
function conversationOf(state: Conversation['state']): Conversation {
  return {
    state,
    running: false,
    send: () => DONE,
    steer: () => DONE,
    stop: () => Promise.resolve(),
    answer: () => Promise.resolve(),
  };
}

/** O histórico do chat, com a conta dada nesta máquina. */
function readyWith(connection: string | null): Conversation {
  return conversationOf({
    status: 'ready',
    history: {
      chat: hello,
      from: 0,
      events: [replied],
      connection,
      running: false,
      partial: null,
      pending: null,
    },
  });
}

const crew = { agents: [], rooms: [] };

describe('OpenedComponent', () => {
  test('[OPEN1-BUS-U01] says when the chat is still loading, or could not be read', () => {
    document.documentElement.lang = 'en';
    const loading = render(
      <OpenedComponent
        conversation={conversationOf({ status: 'loading' })}
        crew={crew}
        thread={thread}
      />,
    );
    expect(loading.container.textContent).toBe('Loading…');
    const failed = render(
      <OpenedComponent
        conversation={conversationOf({
          status: 'failed',
          error: { code: 'not-found', message: 'Sumiu.' },
        })}
        crew={crew}
        thread={thread}
      />,
    );
    expect(failed.container.textContent).toBe('Could not read this chat.');
  });

  test('[OPEN1-BUS-U02] shows the history, and warns when the chat has no account on this machine', () => {
    document.documentElement.lang = 'en';
    const linked = render(
      <OpenedComponent
        conversation={readyWith('claude-code-pessoal')}
        crew={crew}
        thread={thread}
      />,
    );
    const view = within(linked.container);
    expect(view.getByText('Olá! Como posso ajudar?').textContent).toBe('Olá! Como posso ajudar?');
    expect(view.queryByText('This chat has no account on this machine.')).toBe(null);
    const unlinked = render(
      <OpenedComponent conversation={readyWith(null)} crew={crew} thread={thread} />,
    );
    expect(
      within(unlinked.container).getByText('This chat has no account on this machine.').textContent,
    ).toBe('This chat has no account on this machine.');
  });
});
