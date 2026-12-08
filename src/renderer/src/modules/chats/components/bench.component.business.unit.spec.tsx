import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { ChatTile } from '../../agents/hooks/use-chat-tiles.hook';
import type { Conversation } from '../hooks/use-conversation.hook';
import { BenchComponent } from './bench.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

const runtime: Chat['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const lead: Chat = {
  id: 'lead',
  title: 'Revisão',
  runtime,
  createdAt: '2026-11-26T10:00:00.000Z',
  subject: { kind: 'agent', slug: 'revisor' },
  context: { at: '2026-11-26T10:00:05.000Z', used: 100_000, limit: 200_000 },
};
const delegated: Chat = {
  id: 'delegated',
  title: 'Escrita',
  runtime,
  createdAt: '2026-11-26T10:01:00.000Z',
  parent: 'lead',
  subject: { kind: 'agent', slug: 'escritor' },
  context: { at: '2026-11-26T10:01:05.000Z', used: 50_000, limit: 200_000 },
};
const agentOf = (slug: string, name: string) => ({
  slug,
  name,
  description: '',
  avatar: undefined,
  runtime,
  systemPrompt: '',
});
const crew = {
  agents: [agentOf('revisor', 'Revisor'), agentOf('escritor', 'Escritor')],
  rooms: [],
};

const tile: ChatTile = {
  chat: 'lead',
  project: undefined,
  close: () => {},
  closeChats: () => {},
  toggleMaximize: () => {},
  maximized: false,
  moves: undefined,
  opened: () => {},
  shown: true,
};

/** Uma mudança que deu certo (nenhum erro). */
const DONE: Promise<undefined> = Promise.resolve(void 0);

/** A conversa do chat aberto no estado dado. */
function conversationOf(state: Conversation['state']): Conversation {
  return {
    state,
    running: false,
    send: () => DONE,
    steer: () => DONE,
    stop: () => Promise.resolve(),
    answer: () => Promise.resolve(),
  };
}

const ready = conversationOf({
  status: 'ready',
  history: {
    chat: lead,
    from: 0,
    events: [],
    connection: 'claude-code-pessoal',
    running: false,
    partial: null,
    pending: null,
  },
});

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

describe('BenchComponent', () => {
  test('[BENC0-BUS-U01] shows nothing until the history of the chat arrives', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <BenchComponent
        conversation={conversationOf({ status: 'loading' })}
        crew={crew}
        list={[lead]}
        pulls={undefined}
        tile={tile}
      />,
    );
    await settled();
    expect(container.textContent).toBe('');
  });

  test('[BENC0-BUS-U02] out of a project, an agent chat shows its context window and that of each agent born from it, by name, folded until opened', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <BenchComponent
        conversation={ready}
        crew={crew}
        list={[lead, delegated]}
        pulls={undefined}
        tile={tile}
      />,
    );
    await settled();
    const view = within(container);
    expect(view.getByText('Revisor').textContent).toBe('Revisor');
    expect(view.getByText('Escritor').textContent).toBe('Escritor');
    fireEvent.click(view.getByRole('button', { name: 'Revisor' }));
    fireEvent.click(view.getByRole('button', { name: 'Escritor' }));
    expect(view.getByText('Revisor: 100K / 200K · 50%').textContent).toBe(
      'Revisor: 100K / 200K · 50%',
    );
    expect(view.getByText('Escritor: 50K / 200K · 25%').textContent).toBe(
      'Escritor: 50K / 200K · 25%',
    );
  });
});
