import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Subject } from '../../../../../shared/schemas/chat.schema';
import { SubjectComponent } from './subject.component';

const runtime = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'high' as const,
  permissionMode: 'default' as const,
  allowedTools: [],
  disallowedTools: [],
};
const revisor = { slug: 'revisor', name: 'Revisor', description: '', runtime, systemPrompt: '' };
const entrega = {
  slug: 'entrega',
  name: 'Entrega',
  description: '',
  lead: 'revisor',
  members: ['revisor'],
  links: [],
  brief: '',
};

describe('SubjectComponent', () => {
  test('[SUBJEC-BUS-U01] starts on the free chat; the groups are the free chat, the agents and the rooms', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SubjectComponent
        crew={{ agents: [revisor], rooms: [entrega] }}
        onChoose={() => {}}
        subject={undefined}
      />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Talk with' });
    expect(button.textContent).toBe('Free chat');
    fireEvent.click(button);
    const groups = Array.from(container.querySelectorAll('button[title]'));
    expect(groups.map((group) => group.getAttribute('title'))).toStrictEqual([
      'Free chat',
      'Agents',
      'Rooms',
    ]);
  });

  test('[SUBJEC-BUS-U02] choosing an agent, a room or the free chat hands back who the chat talks with', () => {
    document.documentElement.lang = 'en';
    const chosen: (Subject | undefined)[] = [];
    const { container } = render(
      <SubjectComponent
        crew={{ agents: [revisor], rooms: [entrega] }}
        onChoose={(subject) => chosen.push(subject)}
        subject={{ kind: 'room', slug: 'entrega' }}
      />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Talk with' });
    expect(button.textContent).toBe('Entrega');
    fireEvent.click(button);
    fireEvent.click(view.getByRole('button', { name: 'Agents' }));
    fireEvent.click(view.getByText('Revisor'));
    fireEvent.click(view.getByRole('button', { name: 'Talk with' }));
    fireEvent.click(view.getByRole('button', { name: 'Free chat' }));
    fireEvent.click(view.getByRole('button', { name: 'Free chat', pressed: false }));
    expect(chosen).toStrictEqual([{ kind: 'agent', slug: 'revisor' }, undefined]);
  });

  test('[SUBJEC-BUS-U03] without rooms there is no group for them', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SubjectComponent
        crew={{ agents: [revisor], rooms: [] }}
        onChoose={() => {}}
        subject={undefined}
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Talk with' }));
    const groups = Array.from(container.querySelectorAll('button[title]'));
    expect(groups.map((group) => group.getAttribute('title'))).toStrictEqual([
      'Free chat',
      'Agents',
    ]);
  });
});
