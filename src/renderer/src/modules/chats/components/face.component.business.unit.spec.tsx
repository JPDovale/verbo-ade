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
  avatar: { shape: 'classic' as const, color: 'blue' as const },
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

  test('[FACE-BUS-U02] a conversation with an agent shows its mascot, big in the bar and small in the header', () => {
    const subject = { kind: 'agent' as const, slug: 'revisor' };
    const large = render(<FaceComponent chat={{ ...chat, subject }} crew={crew} size="large" />);
    const small = render(<FaceComponent chat={{ ...chat, subject }} crew={crew} size="small" />);
    expect(large.container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible size-10',
    );
    expect(small.container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible size-5',
    );
  });

  test('[FACE-BUS-U03] a conversation with a room shows the mascots of its agents; one that is gone falls back to the provider', () => {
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
    expect(room.container.querySelectorAll('svg')).toHaveLength(2);
    expect(gone.container.querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
    expect(lost.container.querySelector('svg')?.getAttribute('aria-label')).toBe('Claude Code');
  });
});
