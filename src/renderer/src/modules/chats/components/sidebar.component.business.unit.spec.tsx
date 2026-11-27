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

describe('SidebarComponent (chats)', () => {
  test('[CHSIDC-BUS-U01] with no chat open, the new chat sits on top, highlighted, above the chats', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        chats={[hello, blank]}
        onNew={() => {}}
        onOpen={() => {}}
        opened={undefined}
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
      { label: 'Olá', name: null, current: null },
      { label: 'Untitled chat', name: null, current: null },
    ]);
    expect(within(container).getByRole('navigation').getAttribute('aria-label')).toBe('Chats');
  });

  test('[CHSIDC-BUS-U02] the open chat is highlighted; pressing a chat opens it and the + starts a new one', () => {
    const opened: string[] = [];
    const started: string[] = [];
    const { container } = render(
      <SidebarComponent
        chats={[hello, blank]}
        onNew={() => started.push('new')}
        onOpen={(id) => opened.push(id)}
        opened="ola"
      />,
    );
    const view = within(container);
    expect(view.getByRole('button', { name: 'Olá' }).getAttribute('aria-current')).toBe('page');
    expect(view.queryByRole('button', { name: 'New chat', current: 'page' })).toBe(null);
    fireEvent.click(view.getByText('Untitled chat'));
    fireEvent.click(view.getByRole('button', { name: 'New chat' }));
    expect(opened).toStrictEqual(['vazio']);
    expect(started).toStrictEqual(['new']);
  });
});
