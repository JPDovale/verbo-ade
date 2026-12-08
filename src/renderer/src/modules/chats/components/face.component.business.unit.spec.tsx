import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { FaceComponent } from './face.component';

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

const revisor = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  avatar: { icon: 'star' as const, color: 'blue' as const },
  runtime: chat.runtime,
  systemPrompt: '',
};
const escritor = { ...revisor, slug: 'escritor', name: 'Escritor', avatar: undefined };
const entrega = {
  slug: 'entrega',
  name: 'Entrega',
  description: '',
  lead: 'revisor',
  members: ['revisor', 'escritor'],
  links: [],
  brief: '',
};
const crew = { agents: [revisor, escritor], rooms: [entrega] };

describe('FaceComponent', () => {
  test('[FACE-BUS-U01] a free chat shows the mark of its provider', () => {
    const { container } = render(<FaceComponent chat={chat} crew={crew} size="large" />);
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
  });

  test('[FACE-BUS-U02] a conversation with an agent shows its face, big in the bar and small in the header', () => {
    const subject = { kind: 'agent' as const, slug: 'revisor' };
    const large = render(<FaceComponent chat={{ ...chat, subject }} crew={crew} size="large" />);
    const small = render(<FaceComponent chat={{ ...chat, subject }} crew={crew} size="small" />);
    expect(large.container.querySelector('[data-avatar]')?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-10 rounded-xl ring-1 ring-line-strong text-mascot-blue',
    );
    expect(small.container.querySelector('[data-avatar]')?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-5 rounded-md ring-1 ring-line-strong text-mascot-blue',
    );
  });

  test('[FACE-BUS-U04] the face shows what the chat is doing', () => {
    const subject = { kind: 'agent' as const, slug: 'revisor' };
    const view = render(
      <FaceComponent chat={{ ...chat, subject }} crew={crew} size="large" state="working" />,
    );
    expect(view.container.querySelector('[data-avatar]')?.getAttribute('data-state')).toBe(
      'working',
    );
  });

  test('[FACE-BUS-U03] a conversation with a room shows the faces of its agents; one that is gone falls back to the provider', () => {
    const room = render(
      <FaceComponent
        chat={{ ...chat, subject: { kind: 'room', slug: 'entrega' } }}
        crew={crew}
        size="large"
      />,
    );
    const gone = render(
      <FaceComponent
        chat={{ ...chat, subject: { kind: 'room', slug: 'sumida' } }}
        crew={crew}
        size="large"
      />,
    );
    const lost = render(
      <FaceComponent
        chat={{ ...chat, subject: { kind: 'agent', slug: 'sumido' } }}
        crew={crew}
        size="small"
      />,
    );
    expect(room.container.querySelectorAll('[data-avatar]')).toHaveLength(2);
    expect(gone.container.querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
    expect(lost.container.querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
  });

  test('[FACE-BUS-U90] an agent with chats delegated from it shows the room they form, each agent once', () => {
    const lead = { ...chat, subject: { kind: 'agent' as const, slug: 'revisor' } };
    const member = { ...chat, id: 'dele', subject: { kind: 'agent' as const, slug: 'escritor' } };
    const view = render(
      <FaceComponent chat={lead} crew={crew} members={[member, member]} size="large" />,
    );
    expect(view.container.querySelectorAll('[data-avatar]')).toHaveLength(2);
  });

  test('[FACE-BUS-U05] subagents working for a chat do not change its face', () => {
    const helper = { ...chat, id: 'parte', subagent: { caller: 'ola', label: 'testes' } };
    const { container } = render(
      <FaceComponent chat={chat} crew={crew} members={[helper]} size="large" />,
    );
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
  });
});
