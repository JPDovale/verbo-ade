import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { ChatTile } from '../../agents/hooks/use-chat-tiles.hook';
import { useDraft } from '../../agents/hooks/use-draft.hook';
import type { Change, Conversation } from '../hooks/use-conversation.hook';
import type { Library, Opening } from '../hooks/use-library.hook';
import type { Task } from '../hooks/use-task.hook';
import type { Thread } from '../hooks/use-thread.hook';
import { MessageBoxComponent } from './message-box.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

const personal: Connection = {
  id: 'claude-code-pessoal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
};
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
const revisor = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  avatar: undefined,
  runtime: hello.runtime,
  systemPrompt: '',
};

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

/** A tarefa do chat aberto, arquivada ou não, anotando cada pedido de (des)arquivar. */
function taskOf(archived: boolean, archives: boolean[]): Task {
  return {
    archived,
    busy: false,
    blocked: undefined,
    onArchive: (value) => archives.push(value),
    onRemove: () => {},
  };
}

/** Uma mudança que deu certo (nenhum erro). */
const DONE: Promise<undefined> = Promise.resolve(void 0);

/** O que a caixa pediu: cada chat criado, cada mensagem mandada (a quem) e cada janela aberta. */
interface Asked {
  readonly created: Opening[];
  readonly sent: string[];
  readonly opened: string[];
}

function conversationOf(asked: Asked): Conversation {
  return {
    state: { status: 'idle' },
    running: false,
    send: (message, target, change) => {
      asked.sent.push(`${message.text}→${target ?? ''}:${change?.connection ?? ''}`);
      return DONE;
    },
    steer: () => DONE,
    stop: () => Promise.resolve(),
    answer: () => Promise.resolve(),
  };
}

function libraryOf(asked: Asked): Library {
  return {
    state: { status: 'ready', chats: [] },
    reload: () => Promise.resolve(),
    create: (opening) => {
      asked.created.push(opening);
      return Promise.resolve(ok(hello));
    },
    remove: () => Promise.resolve(),
    archive: () => DONE,
  };
}

function tileOf(asked: Asked, chat: string | undefined): ChatTile {
  return {
    chat,
    project: undefined,
    close: () => {},
    closeChats: () => {},
    toggleMaximize: () => {},
    maximized: false,
    moves: undefined,
    opened: (id) => asked.opened.push(id),
    shown: true,
  };
}

/** A caixa com um rascunho de verdade, na conta dada (nenhuma: sem conta). */
function Harness({
  asked,
  account,
  current,
  change,
  shown = 'starter',
  task,
}: {
  readonly shown?: 'starter' | 'opened';
  readonly task?: Task;
  readonly asked: Asked;
  readonly account: string | undefined;
  readonly current?: Chat;
  readonly change?: Change;
}) {
  const editor = useDraft([], undefined, ['claude-code']);
  const choices = { all: [personal], usable: [personal], account, chooseAccount: () => {} };
  return (
    <MessageBoxComponent
      change={change}
      conversation={conversationOf(asked)}
      crew={{ agents: [revisor], rooms: [] }}
      current={current}
      fresh={{ editor, choices }}
      library={libraryOf(asked)}
      live={undefined}
      shown={shown}
      task={task}
      thread={thread}
      tile={tileOf(asked, current?.id)}
    />
  );
}

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

describe('MessageBoxComponent', () => {
  test('[MESSAG-BUS-U01] a new chat waits for an account; with one, the first message creates the chat, opens it and goes to it', async () => {
    document.documentElement.lang = 'en';
    const asked: Asked = { created: [], sent: [], opened: [] };
    const none = render(<Harness account={undefined} asked={asked} />);
    await settled();
    const field = within(none.container).getByLabelText('Message');
    fireEvent.change(field, { target: { value: 'Oi' } });
    expect(
      within(none.container).getByRole('button', { name: 'Send' }).hasAttribute('disabled'),
    ).toBe(true);
    none.unmount();
    const { container } = render(<Harness account={personal.id} asked={asked} />);
    await settled();
    const view = within(container);
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Oi' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(asked.sent).toStrictEqual(['Oi→ola:']));
    expect(asked.created).toStrictEqual([{ connection: personal.id, runtime: hello.runtime }]);
    expect(asked.opened).toStrictEqual(['ola']);
  });

  test('[MESSAG-BUS-U02] an open chat sends with the change of its session; in a room, the box says who receives it', async () => {
    document.documentElement.lang = 'en';
    const asked: Asked = { created: [], sent: [], opened: [] };
    const room = {
      ...hello,
      parent: 'chefe',
      subject: { kind: 'agent', slug: 'revisor' },
    } as const;
    const { container } = render(
      <Harness
        account={personal.id}
        asked={asked}
        change={{ runtime: hello.runtime, connection: personal.id }}
        current={room}
        shown="opened"
      />,
    );
    await settled();
    const view = within(container);
    const field = view.getByLabelText('Message');
    expect(field.getAttribute('placeholder')).toBe(
      'Message @Revisor… (Enter sends, Ctrl+Enter breaks the line)',
    );
    fireEvent.change(field, { target: { value: 'Revise' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(asked.sent).toStrictEqual([`Revise→ola:${personal.id}`]));
    expect(asked.created).toStrictEqual([]);
  });

  test('[MESSAG-BUS-U03] an archived chat takes no message, says why and offers to unarchive it', async () => {
    document.documentElement.lang = 'en';
    const asked: Asked = { created: [], sent: [], opened: [] };
    const archives: boolean[] = [];
    const { container } = render(
      <Harness
        account={personal.id}
        asked={asked}
        change={{ runtime: hello.runtime, connection: personal.id }}
        current={{ ...hello, archivedAt: '2026-11-27T10:00:00.000Z' }}
        shown="opened"
        task={taskOf(true, archives)}
      />,
    );
    await settled();
    const view = within(container);
    const field = view.getByLabelText('Message');
    expect(field.getAttribute('placeholder')).toBe(
      'This conversation is archived: unarchive it to continue, or start a new one.',
    );
    expect(field.hasAttribute('disabled')).toBe(true);
    fireEvent.change(field, { target: { value: 'Continue' } });
    expect(view.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.click(view.getByRole('button', { name: 'Unarchive' }));
    await settled();
    expect(asked.sent).toStrictEqual([]);
    expect(archives).toStrictEqual([false]);
  });

  test('[MESSAG-BUS-U04] a chat that is not archived takes messages, with no button to unarchive', async () => {
    document.documentElement.lang = 'en';
    const asked: Asked = { created: [], sent: [], opened: [] };
    const { container } = render(
      <Harness
        account={personal.id}
        asked={asked}
        change={{ runtime: hello.runtime, connection: personal.id }}
        current={hello}
        shown="opened"
        task={taskOf(false, [])}
      />,
    );
    await settled();
    const view = within(container);
    expect(view.getByLabelText('Message').getAttribute('placeholder')).toBe(
      'Ask anything… (Enter sends, Ctrl+Enter breaks the line)',
    );
    expect(view.queryByRole('button', { name: 'Unarchive' })).toBe(null);
    expect(view.getByLabelText('Message').hasAttribute('disabled')).toBe(false);
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Siga' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(asked.sent).toStrictEqual([`Siga→ola:${personal.id}`]));
  });

  test('[MESSAG-BUS-U05] an open chat whose session is still loading takes text in the box, though it does not send yet', async () => {
    document.documentElement.lang = 'en';
    const asked: Asked = { created: [], sent: [], opened: [] };
    const { container } = render(
      <Harness
        account={personal.id}
        asked={asked}
        current={hello}
        shown="opened"
        task={taskOf(false, [])}
      />,
    );
    await settled();
    const view = within(container);
    expect(view.getByLabelText('Message').hasAttribute('disabled')).toBe(false);
    expect(view.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
  });
});
