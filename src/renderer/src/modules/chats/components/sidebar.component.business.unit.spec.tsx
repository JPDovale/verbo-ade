import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { SidebarComponent } from './sidebar.component';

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
const blank: Chat = {
  id: 'vazio',
  title: '  ',
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  createdAt: '2026-11-26T09:00:00.000Z',
};

const IDLE = { working: [], asking: [], unread: [] };
const NOBODY = { agents: [], rooms: [] };

const REVISOR = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  avatar: { shape: 'classic' as const, color: 'blue' as const },
  runtime: hello.runtime,
  systemPrompt: '',
};
const ROOM = {
  slug: 'entrega',
  name: 'Entrega',
  description: '',
  lead: 'revisor',
  members: ['revisor'],
  links: [],
  brief: '',
};

describe('SidebarComponent (chats)', () => {
  test('[CHSIDC-BUS-U01] the chats in the same card as the agents: the mark of the provider, the title and the model; a new chat open sits on top, highlighted', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        activity={IDLE}
        crew={NOBODY}
        chats={[hello, blank]}
        onOpen={() => {}}
        opened={[undefined, 'ola']}
      />,
    );
    const items = within(container)
      .getAllByRole('button')
      .map((button) => ({
        label: button.textContent,
        name: button.getAttribute('aria-label'),
        current: button.getAttribute('aria-current'),
      }));
    expect(items).toStrictEqual([
      { label: '', name: 'New chat', current: null },
      { label: 'New chat', name: null, current: 'page' },
      { label: 'Oláclaude-opus-5-5', name: null, current: 'page' },
      { label: 'Untitled chatgpt-6.2-sol', name: null, current: null },
    ]);
    const card = within(container).getByText('Olá').closest('button');
    expect(card?.className).toBe(
      'flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors h-14 bg-line text-text',
    );
    expect(card?.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Claude Code');
  });

  test('[CHSIDC-BUS-U02] pressing a chat opens it and the + starts a new one', () => {
    const opened: (string | undefined)[] = [];
    const { container } = render(
      <SidebarComponent
        activity={IDLE}
        crew={NOBODY}
        chats={[hello, blank]}
        onOpen={(id) => opened.push(id)}
        opened={['ola']}
      />,
    );
    const view = within(container);
    expect(view.queryByText('New chat', { selector: 'span' })).toBe(null);
    expect(view.getAllByRole('button')).toHaveLength(3);
    fireEvent.click(view.getByText('Untitled chat'));
    fireEvent.click(view.getByRole('button', { name: 'New chat' }));
    expect(opened).toStrictEqual(['vazio', undefined]);
    expect(
      view
        .getByText('Untitled chat')
        .closest('button')
        ?.querySelector('svg[role="img"]')
        ?.getAttribute('aria-label'),
    ).toBe('Codex');
  });

  test('[CHSIDC-BUS-U03] above the chats, a section for each thing they are doing: needs approval, working, unread', () => {
    document.documentElement.lang = 'en';
    const third: Chat = { ...hello, id: 'tres', title: 'Três' };
    const { container } = render(
      <SidebarComponent
        activity={{ working: ['ola'], asking: ['vazio'], unread: ['tres', 'ola'] }}
        crew={NOBODY}
        chats={[hello, blank, third]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const sections = Array.from(container.querySelectorAll('section')).map((section) => ({
      title: section.firstElementChild?.textContent,
      chats: Array.from(section.querySelectorAll('button:not([aria-label])')).map(
        (button) => button.textContent,
      ),
    }));
    expect(sections).toStrictEqual([
      { title: 'Needs approval', chats: ['Untitled chatgpt-6.2-sol'] },
      { title: 'Working', chats: ['Oláclaude-opus-5-5'] },
      { title: 'Unread', chats: ['Trêsclaude-opus-5-5'] },
      { title: 'Chats', chats: [] },
    ]);
  });

  test('[CHSIDC-BUS-U04] a conversation with an agent shows its mascot and name; with a room, its mark and name', () => {
    document.documentElement.lang = 'en';
    const withAgent: Chat = { ...hello, id: 'a', subject: { kind: 'agent', slug: 'revisor' } };
    const withRoom: Chat = {
      ...hello,
      id: 'r',
      title: 'Sala',
      subject: { kind: 'room', slug: 'entrega' },
    };
    const gone: Chat = { ...blank, id: 'g', subject: { kind: 'agent', slug: 'sumido' } };
    const { container } = render(
      <SidebarComponent
        activity={IDLE}
        chats={[withAgent, withRoom, gone]}
        crew={{ agents: [REVISOR], rooms: [ROOM] }}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const cards = Array.from(container.querySelectorAll('button:not([aria-label])'));
    expect(cards.map((card) => card.textContent)).toStrictEqual([
      'OláRevisor',
      'SalaRoom Entrega',
      'Untitled chatgpt-6.2-sol',
    ]);
    expect(
      cards.map((card) => card.querySelector('svg')?.getAttribute('aria-label') ?? null),
    ).toStrictEqual([null, null, 'Codex']);
  });
  test('[CHSIDC-BUS-U05] a task with a worktree shows the branch of its copy beside the agent', () => {
    const task: Chat = {
      ...hello,
      id: 't',
      title: 'Busca',
      subject: { kind: 'agent', slug: 'revisor' },
      parent: 'ola',
      project: '/repos/loja',
      worktree: { path: '/sandboxes/busca-t2', branch: 'verbo/busca-t1', from: 'main' },
    };
    const { container } = render(
      <SidebarComponent
        activity={IDLE}
        chats={[task]}
        crew={{ agents: [REVISOR], rooms: [] }}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const cards = Array.from(container.querySelectorAll('button:not([aria-label])'));
    expect(cards.map((card) => card.textContent)).toStrictEqual(['BuscaRevisor · verbo/busca-t1']);
  });
});
