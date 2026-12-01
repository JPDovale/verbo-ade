import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { ArchivedComponent } from './archived.component';

const hello: Chat = {
  id: 'ola',
  title: 'Olá',
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  createdAt: '2026-11-26T10:00:00.000Z',
  project: '/loja',
};
const NOBODY = { agents: [], rooms: [] };
/** Quinze conversas arquivadas no projeto, uma por dia, a última a mais recente. */
const many: Chat[] = Array.from({ length: 15 }, (_, index) => ({
  ...hello,
  id: `chat-${String(index)}`,
  title: `Conversa ${String(index)}`,
  archivedAt: new Date(Date.UTC(2026, 10, index + 1, 12)).toISOString(),
}));

describe('ArchivedComponent', () => {
  test('[ARCHIV-BUS-U01] lists the archived conversations of the place, most recently archived first, a page at a time', () => {
    document.documentElement.lang = 'en';
    const elsewhere: Chat = {
      ...hello,
      id: 'fora',
      title: 'Fora',
      archivedAt: '2026-11-30T12:00:00.000Z',
      project: '/blog',
    };
    const opened: string[] = [];
    const { container } = render(
      <ArchivedComponent
        chats={[...many, hello, elsewhere]}
        crew={NOBODY}
        folders={['/loja', '/copias/login']}
        onOpen={(id) => opened.push(id)}
      />,
    );
    const view = within(container);
    const titles = () => view.getAllByRole('button').map((button) => button.textContent);
    expect(titles()).toHaveLength(13);
    expect(titles()[0]).toBe('Conversa 14Archived on Nov 15, 2026');
    fireEvent.click(view.getByRole('button', { name: 'Show more' }));
    expect(titles()).toHaveLength(15);
    expect(view.queryByText('Fora')).toBe(null);
    fireEvent.click(view.getByText('Conversa 0'));
    expect(opened).toStrictEqual(['chat-0']);
  });

  test('[ARCHIV-BUS-U02] with nothing archived in the place, says so', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <ArchivedComponent chats={[hello]} crew={NOBODY} folders={['/loja']} onOpen={() => {}} />,
    );
    expect(within(container).getByText('Nenhuma conversa arquivada aqui.').tagName).toBe('P');
  });
});
