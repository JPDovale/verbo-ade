import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useState } from 'react';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import type { Crew } from '../../agents/hooks/use-chat-tiles.hook';
import { useLibrary } from '../hooks/use-library.hook';
import { PanelComponent } from './panel.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve({ ...HARNESSES, ...answers }[channel]);
    }),
    bus.subscribe,
  );
  return calls;
}

const personal = {
  id: 'claude-code-pessoal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const hello = {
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
} as const;
const at = '2026-11-26T10:00:01.000Z';
const asked = { type: 'user', at, text: 'Oi', images: [] } as const;
const replied = { type: 'text', at, text: 'Olá! Como posso ajudar?' } as const;
/** O estado que o servidor dá ao chat `ola`: lido, parado e livre. */
const status = { id: 'ola', status: 'read', busy: false, blocked: null, lastAt: at } as const;

/**
 * A janela de chat como a seção a usa: a biblioteca de verdade e a janela, que passa a mostrar o chat
 * que nasce; `closes` anota cada vez que ela pede para fechar.
 */
function Harness({
  start,
  closes = [],
  onConnect = () => {},
  crew = { agents: [], rooms: [] },
  project,
  pulls,
}: {
  readonly pulls?: ReadonlyMap<string, readonly PullView[]>;
  readonly project?: string;
  readonly start?: string;
  readonly closes?: string[];
  readonly onConnect?: () => void;
  readonly crew?: Crew;
}) {
  const library = useLibrary();
  const [chat, setChat] = useState(start);
  return (
    <PanelComponent
      crew={crew}
      library={library}
      onConnect={onConnect}
      pulls={pulls}
      tile={{
        chat,
        project,
        close: () => closes.push('close'),
        closeChats: (ids) => closes.push(`closeChats:${ids.join(',')}`),
        toggleMaximize: () => {},
        maximized: false,
        moves: undefined,
        opened: setChat,
        shown: true,
      }}
    />
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('PanelComponent (chats)', () => {
  test('[CHPANC-BUS-U01] opens on a new chat in the first model and account, chosen inside the box; the first message creates the chat, sends it and opens it', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'chats:create': ok(hello),
      'chats:send': ok({ id: 'ola', ok: true }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<Harness />);
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('New chat');
    expect(view.getByRole('button', { name: 'Close' }).tagName).toBe('BUTTON');
    expect((await view.findByRole('button', { name: 'Model' })).textContent).toBe('Opus 5.5');
    expect(view.queryByRole('button', { name: 'Account' })).toBe(null);
    answers['chats:list'] = ok({ chats: [hello], invalid: [], iterating: [] });
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Oi' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('P');
    await waitFor(() => expect(view.getByRole('banner').textContent).toBe('Oláclaude-opus-5-5'));
    expect(calls.filter((call) => call.channel.startsWith('chats:c'))).toStrictEqual([
      {
        channel: 'chats:create',
        input: { connection: 'claude-code-pessoal', runtime: hello.runtime },
      },
    ]);
    expect(calls.filter((call) => call.channel === 'chats:send')).toStrictEqual([
      { channel: 'chats:send', input: { id: 'ola', text: 'Oi', images: [] } },
    ]);
  });

  test('[CHPANC-BUS-U02] a chat window shows its history; deleting the chat closes the window', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
      'chats:remove': ok({ id: 'ola' }),
      'settings:composer': ok({}),
    };
    const calls = mainAnswering(answers);
    const closes: string[] = [];
    const { container } = render(<Harness closes={closes} start="ola" />);
    const view = within(container);
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('P');
    answers['chats:list'] = ok({ chats: [], invalid: [], iterating: [] });
    fireEvent.click(view.getByRole('button', { name: 'Delete chat' }));
    await waitFor(() => expect(closes).toStrictEqual(['closeChats:ola']));
    expect(calls.filter((call) => call.channel === 'chats:remove')).toStrictEqual([
      { channel: 'chats:remove', input: { id: 'ola' } },
    ]);
  });

  test('[CHPANC-BUS-U03] with no account connected, the new chat is only a welcome that leads to the connections, with no box', async () => {
    mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [] }),
      'settings:composer': ok({}),
      'chats:history': ok({ chat: hello, events: [asked], connection: null, running: false }),
    });
    const connects: string[] = [];
    const { container } = render(<Harness onConnect={() => connects.push('connect')} />);
    const view = within(container);
    expect(view.queryByRole('navigation')).toBe(null);
    fireEvent.click(await view.findByRole('button', { name: 'Connect a provider' }));
    expect(connects).toStrictEqual(['connect']);
    expect(view.queryByRole('textbox')).toBe(null);
    expect(view.queryByRole('button', { name: 'Send' })).toBe(null);
  });

  test('[CHPANC-BUS-U04] says when the chats could not be read, or a chat could not be opened', async () => {
    const answers: Record<string, unknown> = {
      'chats:list': fail({ code: 'io-failed', message: 'sem permissão' }),
      'connections:list': ok({ connections: [] }),
      'settings:composer': ok({}),
    };
    mainAnswering(answers);
    const first = render(<Harness />);
    expect((await within(first.container).findByText('Could not read the chats.')).tagName).toBe(
      'P',
    );
    first.unmount();
    answers['chats:list'] = ok({ chats: [hello], invalid: [], iterating: [] });
    answers['chats:history'] = ok({
      chat: hello,
      events: [asked],
      connection: null,
      running: false,
    });
    const second = render(<Harness start="ola" />);
    const view = within(second.container);
    expect((await view.findByText('This chat has no account on this machine.')).tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
    second.unmount();
    answers['chats:history'] = fail({ code: 'not-found', message: 'não existe' });
    const { container } = render(<Harness start="ola" />);
    expect((await within(container).findByText('Could not read this chat.')).tagName).toBe('P');
  });

  test('[CHPANC-BUS-U05] a request of the turn takes the place of the box, and the answer goes to the main process', async () => {
    const ask = { kind: 'permission', tool: 'Bash', input: 'npm test' } as const;
    const calls = mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:history': ok({
        chat: hello,
        events: [asked],
        connection: 'claude-code-pessoal',
        running: true,
        partial: null,
        pending: { id: 'ask-1', ask },
      }),
      'chats:answer': ok({ id: 'ola', answered: true }),
      'settings:composer': ok({}),
    });
    const { container } = render(<Harness start="ola" />);
    const view = within(container);
    expect((await view.findByText('Allow Bash?')).tagName).toBe('SPAN');
    expect(view.queryByLabelText('Message')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Allow' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'chats:answer')).toStrictEqual([
        {
          channel: 'chats:answer',
          input: { id: 'ola', ask: 'ask-1', answer: { kind: 'permission', decision: 'allow' } },
        },
      ]),
    );
  });

  test('[CHPANC-BUS-U06] a new chat does not choose an agent or a room: it starts free, and the chat calls them itself', async () => {
    document.documentElement.lang = 'en';
    const revisor = {
      slug: 'revisor',
      name: 'Revisor',
      description: '',
      runtime: { ...hello.runtime, allowedTools: [], disallowedTools: [] },
      systemPrompt: '',
    };
    const calls = mainAnswering({
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'chats:create': ok(hello),
      'chats:send': ok({ id: 'ola', ok: true }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
    });
    const { container } = render(<Harness crew={{ agents: [revisor], rooms: [] }} />);
    const view = within(container);
    expect(await view.findByRole('button', { name: 'Model' })).not.toBe(null);
    expect(view.queryByRole('button', { name: 'Talk with' })).toBe(null);
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Oi' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    expect((await view.findByText('Olá! Como posso ajudar?')).tagName).toBe('P');
    expect(calls.filter((call) => call.channel.startsWith('chats:c'))).toStrictEqual([
      {
        channel: 'chats:create',
        input: { connection: 'claude-code-pessoal', runtime: hello.runtime },
      },
    ]);
  });

  test('[CHPANC-BUS-U90] a chat with delegated chats shows them together, puts the request of an agent in its frame (no box meanwhile), and deletes the whole room, agents first', async () => {
    document.documentElement.lang = 'en';
    const lead = { ...hello, subject: { kind: 'agent', slug: 'chefe' } };
    const made = { ...hello, id: 'autor', parent: 'ola', title: 'Faça' };
    const pending = { id: 'ask-1', ask: { kind: 'permission', tool: 'Bash', input: 'ls' } };
    const quiet = { connection: personal.id, running: false, partial: null, pending: null };
    // O histórico responde por chat: a chave é o canal com a entrada.
    const histories: Record<string, unknown> = {
      'chats:history {"id":"ola"}': ok({ ...quiet, chat: lead, events: [asked] }),
      'chats:history {"id":"autor"}': ok({
        ...quiet,
        chat: made,
        events: [{ ...asked, text: 'Faça' }],
        pending,
      }),
    };
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [made, lead], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'chats:seen': ok({ id: 'ola', seen: false }),
      'chats:answer': ok({ id: 'autor', answered: true }),
      'chats:remove': ok({ id: 'ola' }),
    };
    const calls: Call[] = [];
    window.verbo = bridgeOf(
      verboContracts,
      ScriptedMock.answering((channel, input) => {
        calls.push({ channel, input });
        return Promise.resolve(
          histories[`${channel} ${JSON.stringify(input)}`] ?? { ...HARNESSES, ...answers }[channel],
        );
      }),
    );
    const { container } = render(<Harness start="ola" />);
    // O pedido do agente entra no quadro dele, no fim da conversa da sala (a caixa some).
    await waitFor(() =>
      expect(within(container).getByRole('button', { name: 'Allow' })).toBeTruthy(),
    );
    const articles = within(container).getAllByRole('article');
    expect(articles[0]?.getAttribute('aria-label')).toBe('chefe');
    expect(
      within(articles.at(-1) ?? container).getByRole('button', { name: 'Allow' }),
    ).toBeTruthy();
    expect(within(container).getByText('@Claude Code').tagName).toBe('SPAN');
    fireEvent.click(within(container).getByRole('button', { name: 'Allow' }));
    fireEvent.click(within(container).getByRole('button', { name: 'Delete chat' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'chats:remove')).toStrictEqual([
        { channel: 'chats:remove', input: { id: 'autor' } },
        { channel: 'chats:remove', input: { id: 'ola' } },
      ]),
    );
    expect(calls.filter((call) => call.channel === 'chats:answer')).toStrictEqual([
      {
        channel: 'chats:answer',
        input: { id: 'autor', ask: 'ask-1', answer: { kind: 'permission', decision: 'allow' } },
      },
    ]);
  });

  test('[CHPANC-BUS-U91] pressing an image of the chat opens the viewer over everything, on it, with every image; closing brings the chat back', async () => {
    document.documentElement.lang = 'en';
    const sent = { ...asked, images: ['attachments/um.png', 'attachments/dois.png'] };
    mainAnswering({
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'chats:seen': ok({ id: 'ola', seen: false }),
      'chats:file': ok({ kind: 'image', mediaType: 'image/png', data: 'AAAA' }),
      'chats:history': ok({
        chat: hello,
        events: [sent],
        connection: personal.id,
        running: false,
        partial: null,
        pending: null,
      }),
    });
    const { container } = render(<Harness start="ola" />);
    fireEvent.click(await within(container).findByRole('button', { name: 'View dois.png' }));
    expect(within(container).getByRole('dialog').getAttribute('aria-label')).toBe('Image 2 of 2');
    fireEvent.keyDown(within(container).getByRole('dialog'), { key: 'Escape' });
    expect(within(container).queryByRole('dialog')).toBe(null);
  });

  test('[CHPANC-BUS-U92] a chat of a project shows on the right the sandbox up where it works', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const worktree = { path: '/copias/login', branch: 'verbo/login', from: 'main' };
    const chat = { ...hello, project: '/loja', worktree };
    mainAnswering({
      'chats:list': ok({ chats: [chat], invalid: [], iterating: [] }),
      'chats:history': ok({ chat, events: [asked], connection: personal.id, running: false }),
      'chats:seen': ok({ id: 'ola' }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'tests:list': ok({ parallel: 1, suites: [], runs: [], total: 0 }),
      'sandboxes:usage': ok({ usage: [] }),
      'chats:spec': ok(null),
      'sandboxes:list': ok({
        sandboxes: [
          {
            id: 'login',
            kind: 'task',
            project: '/loja',
            name: 'Login',
            path: worktree.path,
            from: 'main',
            branch: worktree.branch,
            ports: { PORT: 20001 },
            status: 'running',
            url: 'http://localhost:20001',
            error: null,
          },
        ],
      }),
    });
    const { container, unmount } = render(<Harness start="ola" />);
    const section = await within(container).findByRole('complementary', { name: 'Environment' });
    expect(within(section).getByText('verbo/login').tagName).toBe('SPAN');
    unmount();
  });

  test('[CHPANC-BUS-U93] an agent chat counts the tests of the agents it called, and of theirs', async () => {
    document.documentElement.lang = 'en';
    const subject = { kind: 'agent', slug: 'polaris' } as const;
    const chat = { ...hello, project: '/loja', subject };
    const worktree = { path: '/copias/login', branch: 'verbo/login', from: 'main' };
    const called = { ...chat, id: 'lead', parent: 'ola', worktree };
    const deeper = { ...chat, id: 'worker', parent: 'lead', worktree };
    const calls = mainAnswering({
      'chats:list': ok({ chats: [chat, called, deeper], invalid: [], iterating: [] }),
      'chats:history': ok({ chat, events: [asked], connection: personal.id, running: false }),
      'chats:seen': ok({ id: 'ola' }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'sandboxes:list': ok({ sandboxes: [] }),
      'tests:list': ok({ parallel: 1, suites: [], runs: [], total: 0 }),
      'chats:spec': ok(null),
    });
    const { unmount } = render(<Harness start="ola" />);
    await waitFor(() =>
      expect(calls.findLast((call) => call.channel === 'tests:list')?.input).toStrictEqual({
        project: '/loja',
        limit: 10_000,
        chats: ['ola', 'lead', 'worker'],
        sources: ['/copias/login'],
        branches: ['verbo/login'],
        since: '2026-11-26T10:00:00.000Z',
      }),
    );
    unmount();
  });

  test('[CHPANC-BUS-U95] a plain chat counts only its own tests, not those of the agents it called', async () => {
    document.documentElement.lang = 'en';
    const chat = { ...hello, project: '/loja' };
    const worktree = { path: '/copias/login', branch: 'verbo/login', from: 'main' };
    const called = { ...chat, id: 'lead', parent: 'ola', worktree };
    const calls = mainAnswering({
      'chats:list': ok({ chats: [chat, called], invalid: [], iterating: [] }),
      'chats:history': ok({ chat, events: [asked], connection: personal.id, running: false }),
      'chats:seen': ok({ id: 'ola' }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'sandboxes:list': ok({ sandboxes: [] }),
      'tests:list': ok({ parallel: 1, suites: [], runs: [], total: 0 }),
      'chats:spec': ok(null),
    });
    const { container, unmount } = render(<Harness start="ola" />);
    await waitFor(() =>
      expect(calls.findLast((call) => call.channel === 'tests:list')?.input).toStrictEqual({
        project: '/loja',
        limit: 10_000,
        chats: ['ola'],
        sources: [],
        branches: [],
        since: '2026-11-26T10:00:00.000Z',
      }),
    );
    expect(within(container).queryByRole('complementary', { name: 'Environment' })).toBe(null);
    unmount();
  });

  test('[CHPANC-BUS-U07] while the turn runs, the open chat shows the newest reading of its history, with the size of the window its chat.md knows', async () => {
    document.documentElement.lang = 'en';
    const chat = { ...hello, context: { at, used: 20_000, limit: 200_000 } };
    const later = '2026-11-26T10:05:00.000Z';
    mainAnswering({
      'chats:list': ok({ chats: [chat], invalid: [], iterating: [] }),
      'chats:history': ok({
        chat,
        events: [asked, { type: 'usage', at: later, used: 50_000, live: true }],
        connection: personal.id,
        running: true,
      }),
      'chats:seen': ok({ id: 'ola' }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
    });
    const { container, unmount } = render(<Harness start="ola" />);
    const dock = await within(container).findByRole('complementary', { name: 'Environment' });
    await waitFor(() =>
      expect(dock.textContent).toBe(
        'EnvironmentContext windowClaude Code50K / 200K · 25%Claude Code: 50K / 200K · 25%' +
          'During the turn: the total of the last answer; the parts arrive when it ends.',
      ),
    );
    unmount();
  });

  test('[CHPANC-BUS-U98] a plain chat shows only its own context window, not those of the agents it called', async () => {
    document.documentElement.lang = 'en';
    const context = { at, used: 20_000, limit: 200_000 };
    const chat = { ...hello, context };
    const subject = { kind: 'agent', slug: 'polaris' } as const;
    const called = { ...hello, id: 'lead', parent: 'ola', subject, context };
    mainAnswering({
      'chats:list': ok({ chats: [chat, called], invalid: [], iterating: [] }),
      'chats:history': ok({ chat, events: [asked], connection: personal.id, running: false }),
      'chats:seen': ok({ id: 'ola' }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
    });
    const { container, unmount } = render(<Harness start="ola" />);
    const dock = await within(container).findByRole('complementary', { name: 'Environment' });
    await waitFor(() =>
      expect(dock.textContent).toBe(
        'EnvironmentContext windowClaude Code20K / 200K · 10%Claude Code: 20K / 200K · 10%' +
          'Total only: this reading did not come split into parts (Codex only gives the total).',
      ),
    );
    unmount();
  });

  test('[CHPANC-BUS-U99] an agent chat shows its window and that of each agent born from it, even those still with no reading', async () => {
    document.documentElement.lang = 'en';
    const subject = { kind: 'agent', slug: 'polaris' } as const;
    const chat = { ...hello, id: 'lead', parent: 'ola', subject };
    const worker = {
      ...hello,
      id: 'worker',
      parent: 'lead',
      subject: { kind: 'agent', slug: 'rigel' },
    };
    const writer = {
      ...hello,
      id: 'writer',
      parent: 'lead',
      subject: { kind: 'agent', slug: 'deneb' },
      context: { at, used: 84_000, limit: 400_000 },
    };
    mainAnswering({
      'chats:list': ok({ chats: [chat, worker, writer], invalid: [], iterating: [] }),
      'chats:history': ok({ chat, events: [asked], connection: personal.id, running: true }),
      'chats:seen': ok({ id: 'lead' }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
    });
    const { container, unmount } = render(<Harness start="lead" />);
    const dock = await within(container).findByRole('complementary', { name: 'Environment' });
    await waitFor(() =>
      expect(dock.textContent).toBe(
        'EnvironmentContext windowpolarisNo reading yet: it arrives when its turn ends.' +
          'rigelNo reading yet: it arrives when its turn ends.' +
          'deneb84K / 400K · 21%deneb: 84K / 400K · 21%' +
          'Total only: this reading did not come split into parts (Codex only gives the total).',
      ),
    );
    unmount();
  });

  test('[CHPANC-BUS-U94] a new chat of a project chooses where to work in the box, and is created there', async () => {
    document.documentElement.lang = 'en';
    const worktree = { path: '/copias/busca', branch: 'verbo/busca', from: 'main' };
    const chat = { ...hello, project: '/loja', worktree };
    const calls = mainAnswering({
      'chats:list': ok({ chats: [], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'settings:composer': ok({}),
      'sandboxes:list': ok({ sandboxes: [] }),
      'chats:create': ok(chat),
      'chats:send': ok({ id: 'ola', ok: true }),
      'chats:history': ok({ chat, events: [asked], connection: personal.id, running: false }),
      'chats:seen': ok({ id: 'ola' }),
      'tests:list': ok({ parallel: 1, suites: [], runs: [], total: 0 }),
      'chats:spec': ok(null),
    });
    const { container, unmount } = render(<Harness project="/loja" />);
    const view = within(container);
    const where = await view.findByRole('button', { name: 'Where to work' });
    expect(where.textContent).toBe('Project folder');
    await view.findByRole('button', { name: 'Model' });
    fireEvent.click(where);
    fireEvent.click(view.getByRole('button', { name: 'New worktree' }));
    fireEvent.change(view.getByLabelText('Message'), { target: { value: 'Busca' } });
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'chats:create')).toStrictEqual([
        {
          channel: 'chats:create',
          input: {
            connection: personal.id,
            runtime: hello.runtime,
            project: '/loja',
            worktree: { kind: 'new', name: 'Busca' },
          },
        },
      ]),
    );
    await waitFor(() => expect(view.queryByRole('button', { name: 'Where to work' })).toBe(null));
    unmount();
  });

  test('[CHPANC-BUS-U96] the header abandons or resumes the task, and archives it unless it has an open pull request', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [], iterating: [] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
      'chats:abandon': ok({ id: 'ola', abandoned: true }),
      'chats:archive': ok({ id: 'ola', archived: true }),
      'chats:statuses': ok({ chats: [{ ...status, blocked: 'open-pull' }] }),
      'settings:composer': ok({}),
    };
    const calls = mainAnswering(answers);
    const pull = {
      chat: 'ola',
      project: '/loja',
      url: 'https://github.com/ana/loja/pull/7',
      openedByAgent: true,
      verdict: 'open' as const,
      events: [],
    };
    const { container, rerender } = render(
      <Harness pulls={new Map([['ola', [pull]]])} start="ola" />,
    );
    const view = within(container);
    const blocked = await view.findByRole('button', {
      name: 'Has an open pull request: archive it after the merge',
    });
    expect(blocked.hasAttribute('disabled')).toBe(true);
    answers['chats:list'] = ok({
      chats: [{ ...hello, abandonedAt: at }],
      invalid: [],
      iterating: [],
    });
    fireEvent.click(view.getByRole('button', { name: 'Abandon task' }));
    expect((await view.findByRole('button', { name: 'Resume task' })).tagName).toBe('BUTTON');
    // O PR mergeou: o servidor tira o bloqueio e avisa.
    answers['chats:statuses'] = ok({ chats: [status] });
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'ola' }));
    const closes: string[] = [];
    rerender(<Harness closes={closes} start="ola" />);
    answers['chats:list'] = ok({
      chats: [{ ...hello, archivedAt: at }],
      invalid: [],
      iterating: [],
    });
    fireEvent.click(await view.findByRole('button', { name: 'Archive' }));
    expect((await view.findByRole('button', { name: 'Unarchive' })).tagName).toBe('BUTTON');
    // Arquivada, a aba do chat se fecha.
    expect(closes).toStrictEqual(['closeChats:ola']);
    expect(
      calls.filter((call) => call.channel === 'chats:abandon' || call.channel === 'chats:archive'),
    ).toStrictEqual([
      { channel: 'chats:abandon', input: { id: 'ola', abandoned: true } },
      { channel: 'chats:archive', input: { id: 'ola', archived: true } },
    ]);
  });

  test('[CHPANC-BUS-U97] a conversation that iterates in a worktree marks its task as concluded from the header, and reopens it; any other has no such button', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'chats:list': ok({ chats: [hello], invalid: [], iterating: ['ola'] }),
      'connections:list': ok({ connections: [personal] }),
      'chats:history': ok({
        chat: hello,
        events: [asked, replied],
        connection: 'claude-code-pessoal',
        running: false,
      }),
      'chats:conclude': ok({ id: 'ola', concluded: true }),
      'settings:composer': ok({}),
    };
    const calls = mainAnswering(answers);
    const { container, unmount } = render(<Harness start="ola" />);
    const view = within(container);
    const conclude = await view.findByRole('button', { name: 'Mark task as concluded' });
    answers['chats:list'] = ok({
      chats: [{ ...hello, concludedAt: at }],
      invalid: [],
      iterating: ['ola'],
    });
    fireEvent.click(conclude);
    expect((await view.findByRole('button', { name: 'Reopen task' })).tagName).toBe('BUTTON');
    answers['chats:list'] = ok({ chats: [hello], invalid: [], iterating: [] });
    fireEvent.click(view.getByRole('button', { name: 'Reopen task' }));
    await waitFor(() =>
      expect(view.queryByRole('button', { name: 'Mark task as concluded' })).toBe(null),
    );
    expect(view.queryByRole('button', { name: 'Reopen task' })).toBe(null);
    expect(calls.filter((call) => call.channel === 'chats:conclude')).toStrictEqual([
      { channel: 'chats:conclude', input: { id: 'ola', concluded: true } },
      { channel: 'chats:conclude', input: { id: 'ola', concluded: false } },
    ]);
    unmount();
  });
});
