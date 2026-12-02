import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { ThreadComponent } from './thread.component';

const person: Chat = {
  id: 'pessoa',
  title: 'Entregar',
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
const maker: Chat = {
  ...person,
  id: 'autor',
  parent: 'pessoa',
  subject: { kind: 'agent', slug: 'rigel' },
  worktree: { path: '/p', branch: 'verbo/tarefa', from: 'main' },
};
const rigel = {
  slug: 'rigel',
  name: 'Rigel',
  description: '',
  runtime: person.runtime,
  systemPrompt: '',
};
const crew = { agents: [rigel], rooms: [] };
const at = '2026-11-26T10:00:01.000Z';
const asked: ChatEvent = { type: 'user', at, text: 'Entregue', images: [] };
const task: ChatEvent = { type: 'user', at: '2026-11-26T10:00:02.000Z', text: 'Faça', images: [] };
const said: ChatEvent = { type: 'text', at: '2026-11-26T10:00:03.000Z', text: 'Feito' };
const quiet = { running: false, asking: false, partial: null };

/** O nome de cada fala, na ordem em que aparecem. */
function speeches(container: HTMLElement): (string | null)[] {
  return within(container)
    .getAllByRole('article')
    .map((article) => article.getAttribute('aria-label'));
}

describe('ThreadComponent', () => {
  test('[THREAD-BUS-U01] shows the conversations as one: the message from one to the other and what each one said, with their names', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <ThreadComponent
        crew={crew}
        onStop={() => {}}
        parts={[
          { ...quiet, chat: person, events: [asked] },
          { ...quiet, chat: maker, events: [task, said] },
        ]}
      />,
    );
    expect(speeches(container)).toStrictEqual(['Claude Code', 'Rigel verbo/tarefa']);
    expect(within(container).getByText('Feito').textContent).toBe('Feito');
    expect(within(container).queryByRole('button', { name: 'Stop Rigel' })).toBe(null);
  });

  test('[THREAD-BUS-U02] who is still working shows it at the end and can be stopped from there; the one who leads, only waiting for it, does not show as working', () => {
    document.documentElement.lang = 'en';
    const stops: string[] = [];
    const { container } = render(
      <ThreadComponent
        crew={crew}
        onStop={(chat) => stops.push(chat)}
        parts={[
          { ...quiet, chat: person, events: [asked], running: true },
          { ...quiet, chat: maker, events: [task], running: true },
        ]}
      />,
    );
    expect(speeches(container)).toStrictEqual(['Claude Code', 'Rigel verbo/tarefa']);
    fireEvent.click(within(container).getByRole('button', { name: 'Stop Rigel' }));
    expect(stops).toStrictEqual(['autor']);
    expect(within(container).queryByRole('button', { name: 'Stop Claude Code' })).toBe(null);
  });

  test('[THREAD-BUS-U03] the one who leads shows as working when nobody works for it, or when it asks the person something', () => {
    document.documentElement.lang = 'en';
    const lead = { ...quiet, chat: person, events: [asked], running: true };
    const { container, rerender } = render(
      <ThreadComponent
        crew={crew}
        onStop={() => {}}
        parts={[lead, { ...quiet, chat: maker, events: [task, said] }]}
      />,
    );
    expect(speeches(container)).toStrictEqual(['Claude Code', 'Rigel verbo/tarefa', 'Claude Code']);
    rerender(
      <ThreadComponent
        crew={crew}
        onStop={() => {}}
        parts={[
          { ...lead, asking: true },
          { ...quiet, chat: maker, events: [task], running: true },
        ]}
      />,
    );
    expect(speeches(container)).toStrictEqual(['Claude Code', 'Claude Code', 'Rigel verbo/tarefa']);
  });

  test('[THREAD-BUS-U04] a subagent speaks by the label of its part and its provider; the caller, only waiting for it, does not show as working', () => {
    document.documentElement.lang = 'en';
    const helper: Chat = {
      ...person,
      id: 'parte',
      runtime: {
        provider: 'codex',
        model: 'gpt-6.2-sol',
        reasoningEffort: 'medium',
        approvalPolicy: 'never',
        sandbox: 'workspace-write',
      },
      subagent: { caller: 'pessoa', label: 'testes da API' },
    };
    const handed: ChatEvent = {
      type: 'tool',
      at: '2026-11-26T10:00:01.500Z',
      call: 'c1',
      name: 'mcp__verbo__run_subagents',
      input: '{"subagents":[{"label":"testes da API"',
    };
    const { container } = render(
      <ThreadComponent
        crew={crew}
        onStop={() => {}}
        parts={[
          { ...quiet, chat: person, events: [asked, handed], running: true },
          { ...quiet, chat: helper, events: [task], running: true },
        ]}
      />,
    );
    expect(speeches(container)).toStrictEqual(['Claude Code', 'testes da API · Codex']);
    expect(within(container).queryByRole('button', { name: 'Stop Claude Code' })).toBe(null);
    expect(
      within(container).getByRole('button', { name: 'Stop testes da API · Codex' }).tagName,
    ).toBe('BUTTON');
  });
});
