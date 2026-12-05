import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { ChatTile } from '../../agents/hooks/use-chat-tiles.hook';
import type { Task } from '../hooks/use-task.hook';
import type { Thread } from '../hooks/use-thread.hook';
import { HeadingComponent } from './heading.component';

const chat: Chat = {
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

const crew = { agents: [], rooms: [] };

/** A janela, anotando cada botão dela apertado. */
function tileOf(pressed: string[]): ChatTile {
  return {
    chat: 'ola',
    project: undefined,
    close: () => pressed.push('close'),
    closeChats: () => {},
    toggleMaximize: () => pressed.push('maximize'),
    maximized: false,
    moves: undefined,
    opened: () => {},
    shown: true,
  };
}

/** A tarefa do chat, anotando cada ação pedida. */
function taskOf(pressed: string[], extra: Partial<Task> = {}): Task {
  return {
    abandoned: false,
    archived: false,
    concluded: false,
    busy: false,
    blocked: undefined,
    onAbandon: (abandoned) => pressed.push(`abandon:${abandoned}`),
    onArchive: (archived) => pressed.push(`archive:${archived}`),
    onConclude: undefined,
    onRemove: () => pressed.push('remove'),
    ...extra,
  };
}

/** Os nomes dos botões do cabeçalho, na ordem. */
function labelsOf(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('button')].map((button) =>
    button.getAttribute('aria-label'),
  );
}

describe('HeadingComponent', () => {
  test('[HEADIN-BUS-U01] a new chat says so, with only the buttons of the window', () => {
    document.documentElement.lang = 'en';
    const pressed: string[] = [];
    const { container } = render(
      <HeadingComponent
        chat={undefined}
        crew={crew}
        task={undefined}
        thread={thread}
        tile={tileOf(pressed)}
      />,
    );
    expect(container.textContent).toBe('New chat');
    expect(labelsOf(container)).toStrictEqual(['Maximize', 'Close']);
    fireEvent.click(within(container).getByRole('button', { name: 'Close' }));
    expect(pressed).toStrictEqual(['close']);
  });

  test('[HEADIN-BUS-U02] an open chat shows its title and model, and its task actions answer', () => {
    document.documentElement.lang = 'en';
    const pressed: string[] = [];
    const { container } = render(
      <HeadingComponent
        chat={chat}
        crew={crew}
        task={taskOf(pressed, { onConclude: (concluded) => pressed.push(`conclude:${concluded}`) })}
        thread={thread}
        tile={tileOf(pressed)}
      />,
    );
    const view = within(container);
    expect(view.getByText('Olá').textContent).toBe('Olá');
    expect(view.getByText('claude-opus-5-5').textContent).toBe('claude-opus-5-5');
    expect(labelsOf(container)).toStrictEqual([
      'Mark task as concluded',
      'Abandon task',
      'Archive',
      'Delete chat',
      'Maximize',
      'Close',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Mark task as concluded' }));
    fireEvent.click(view.getByRole('button', { name: 'Abandon task' }));
    fireEvent.click(view.getByRole('button', { name: 'Archive' }));
    fireEvent.click(view.getByRole('button', { name: 'Delete chat' }));
    expect(pressed).toStrictEqual(['conclude:true', 'abandon:true', 'archive:true', 'remove']);
  });

  test('[HEADIN-BUS-U03] a task with an open pull request cannot be archived, and says why', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <HeadingComponent
        chat={{ ...chat, title: ' ' }}
        crew={crew}
        task={taskOf([], { blocked: 'Has an open pull request', abandoned: true })}
        thread={thread}
        tile={tileOf([])}
      />,
    );
    const view = within(container);
    expect(view.getByText('Untitled chat').textContent).toBe('Untitled chat');
    expect(
      view.getByRole('button', { name: 'Has an open pull request' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(view.getByRole('button', { name: 'Resume task' }).hasAttribute('disabled')).toBe(false);
  });
});
