import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Thread } from '../hooks/use-thread.hook';
import { MemberAskComponent } from './member-ask.component';

const runtime: Chat['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const delegated: Chat = {
  id: 'revisao',
  title: 'Revisão',
  runtime,
  createdAt: '2026-11-26T10:00:00.000Z',
  parent: 'ola',
  subject: { kind: 'agent', slug: 'revisor' },
};
const revisor = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  avatar: undefined,
  runtime,
  systemPrompt: '',
};
const pending = { id: 'ask-1', ask: { kind: 'permission', tool: 'Bash', input: 'ls' } } as const;

/** Os delegados do chat, anotando cada resposta dada a um deles. */
function threadOf(answers: string[]): Thread {
  return {
    members: [delegated],
    helpers: [],
    histories: [],
    caller: undefined,
    busy: false,
    asking: null,
    answer: (chat, ask, answer) => {
      answers.push(`${chat}:${ask}:${answer.kind}`);
      return Promise.resolve();
    },
    stop: () => Promise.resolve(),
  };
}

describe('MemberAskComponent', () => {
  test('[MEMBER-BUS-U01] the request of an agent says whose it is, and the answer goes to its chat', () => {
    document.documentElement.lang = 'en';
    const answers: string[] = [];
    const { container } = render(
      <MemberAskComponent
        asking={{ chat: delegated, pending }}
        crew={{ agents: [revisor], rooms: [] }}
        thread={threadOf(answers)}
      />,
    );
    const view = within(container);
    expect(view.getByText('Revisor is waiting for you').textContent).toBe(
      'Revisor is waiting for you',
    );
    fireEvent.click(view.getByText('Allow'));
    expect(answers).toStrictEqual(['revisao:ask-1:permission']);
  });

  test('[MEMBER-BUS-U02] a subagent is named by its label; an unknown agent, by the chat title', () => {
    document.documentElement.lang = 'en';
    const helper = { ...delegated, subagent: { caller: 'ola', label: 'Explorer' } };
    const labelled = render(
      <MemberAskComponent
        asking={{ chat: helper, pending }}
        crew={{ agents: [revisor], rooms: [] }}
        thread={threadOf([])}
      />,
    );
    expect(within(labelled.container).getByText('Explorer is waiting for you').tagName).toBe('P');
    const unknown = render(
      <MemberAskComponent
        asking={{ chat: delegated, pending }}
        crew={{ agents: [], rooms: [] }}
        thread={threadOf([])}
      />,
    );
    expect(within(unknown.container).getByText('Revisão is waiting for you').tagName).toBe('P');
  });
});
