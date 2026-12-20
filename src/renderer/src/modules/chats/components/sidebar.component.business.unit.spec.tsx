import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { Profiler, type ReactElement } from 'react';
import { beforeEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { useLibrary } from '../hooks/use-library.hook';
import { useTask, type Task } from '../hooks/use-task.hook';
import type { Status, StatusOf } from '../hooks/use-status.hook';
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

/**
 * O estado que o servidor deu a cada conversa (já com os chats que trabalham para ela); as outras,
 * paradas e vistas, pela última mensagem delas.
 */
function statuses(known: Readonly<Record<string, Status>> = {}): StatusOf {
  return (chat) => ({
    id: chat.id,
    status: known[chat.id] ?? 'read',
    busy: false,
    blocked: null,
    lastAt: chat.lastAt ?? chat.createdAt,
  });
}
const NOTHING = (): void => undefined;

/** O PR aberto da branch de um chat, como o GitHub o vê agora. */
const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Login com e-mail',
    state: 'open',
    draft: false,
    author: 'ana',
    head: 'verbo/login',
    base: 'main',
    additions: 120,
    deletions: 30,
    changedFiles: 4,
    commits: 3,
    comments: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    checks: { passed: 3, failed: 0, pending: 0, skipped: 0 },
    review: 'approved',
  },
};

/** O servidor responde o PR da branch de cada chat de projeto: este. */
function answeringPull(pull: ChatPull | null): void {
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ pull })));
}

beforeEach(() => answeringPull(null));
beforeEach(() => sessionStorage.clear());
const NOBODY = { agents: [], rooms: [] };

const REVISOR = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  avatar: { icon: 'star' as const, color: 'blue' as const },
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

/** Uma conversa com o Revisor. */
function talk(id: string): Chat {
  return { ...hello, id, subject: { kind: 'agent', slug: 'revisor' } };
}

/** Uma tarefa parada, que não faz nada ao arquivar nem ao apagar. */
const QUIET: Task = {
  archived: false,
  busy: false,
  blocked: undefined,
  onArchive: NOTHING,
  onRemove: NOTHING,
};

/**
 * A ponte de verdade com o servidor que responde cada chamada só quando a spec manda (pela ordem
 * delas): os canais chamados.
 */
function deferring(): {
  readonly calls: string[];
  readonly answer: (index: number, value: unknown) => void;
} {
  const calls: string[] = [];
  const replies: ((value: unknown) => void)[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    calls.push(channel);
    return new Promise((resolve) => {
      replies.push(resolve);
    });
  });
  return { calls, answer: (index, value) => replies[index]?.(value) };
}

/** A barra como o app a liga: a lista de verdade (relida pela ponte) e a tarefa de cada conversa. */
function Wired(): ReactElement {
  const library = useLibrary();
  const taskOf = useTask({ statusOf: statuses(), library, closeChats: NOTHING });
  return (
    <SidebarComponent
      statusOf={statuses()}
      crew={NOBODY}
      chats={('chats' in library.state && library.state.chats) || []}
      onOpen={NOTHING}
      opened={[]}
      taskOf={taskOf}
    />
  );
}

/** As linhas da barra (as conversas e quem trabalha para elas), sem os botões com nome próprio. */
function linesOf(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('button:not([aria-label])'));
}

/** O que os rostos dentro de um item mostram. */
function states(button: HTMLElement | undefined): (string | null)[] {
  return [...(button?.querySelectorAll('[data-avatar]') ?? [])].map((one) =>
    one.getAttribute('data-state'),
  );
}

describe('SidebarComponent (chats)', () => {
  test('[CHSIDC-BUS-U01] each chat is a low line: the mark of the provider, the title and the model; a new chat being written is not listed yet', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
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
      { label: 'Oláclaude-opus-5-5', name: null, current: 'page' },
      { label: 'Untitled chatgpt-6.2-sol', name: null, current: null },
    ]);
    const card = within(container).getByText('Olá').closest('button');
    expect(card?.className).toBe(
      'flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors h-11 bg-line text-text',
    );
    expect(card?.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Claude Code');
  });

  test('[CHSIDC-BUS-U02] pressing a chat opens it; the new one being written has no item', () => {
    const opened: (string | undefined)[] = [];
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={NOBODY}
        chats={[hello, blank]}
        onOpen={(id) => opened.push(id)}
        opened={['ola', undefined]}
      />,
    );
    const view = within(container);
    expect(view.queryByRole('button', { name: 'Untitled chat' })).toBe(null);
    expect(view.getAllByRole('button')).toHaveLength(2);
    fireEvent.click(view.getByText('Untitled chat'));
    expect(view.queryByRole('button', { name: 'New chat' })).toBe(null);
    expect(opened).toStrictEqual(['vazio']);
    expect(
      view
        .getByText('Untitled chat')
        .closest('button')
        ?.querySelector('svg[role="img"]')
        ?.getAttribute('aria-label'),
    ).toBe('Codex');
  });

  test('[CHSIDC-BUS-U03] the chats fall in bands: what waits for the person on top, what is left to read below it, then the rest, and what runs at the bottom; each band by the last message, each chat saying what it is doing, the ones that call the person standing out', () => {
    document.documentElement.lang = 'en';
    const asking: Chat = { ...blank, lastAt: '2026-11-26T12:00:00.000Z' };
    const question: Chat = {
      ...hello,
      id: 'q',
      title: 'Pergunta',
      createdAt: '2026-11-26T09:30:00.000Z',
    };
    const unread: Chat = {
      ...hello,
      id: 'tres',
      title: 'Três',
      createdAt: '2026-11-26T08:00:00.000Z',
    };
    const seen: Chat = {
      ...hello,
      id: 'velha',
      title: 'Velha',
      createdAt: '2026-11-26T07:00:00.000Z',
    };
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({
          vazio: 'approval',
          q: 'question',
          ola: 'working',
          tres: 'unread',
          velha: 'read',
        })}
        crew={NOBODY}
        chats={[unread, hello, seen, question, asking]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const view = within(container);
    expect(
      Array.from(container.querySelectorAll('section'), (band) => [
        band.firstElementChild?.textContent,
        ...Array.from(band.querySelectorAll('button'), (button) => button.textContent),
      ]),
    ).toStrictEqual([
      [
        'Waiting for you',
        'Untitled chatWaiting for your approval · gpt-6.2-sol',
        'PerguntaWaiting for your answer · claude-opus-5-5',
      ],
      ['To read', 'Trêsclaude-opus-5-5'],
      ['Recent', 'Velhaclaude-opus-5-5'],
      ['Running', 'Oláclaude-opus-5-5'],
    ]);
    expect(view.getByLabelText('Waiting for your approval').tagName).toBe('svg');
    expect(view.getByLabelText('Waiting for your answer').tagName).toBe('svg');
    expect(view.getByLabelText('Working').tagName).toBe('OUTPUT');
    expect(view.getByLabelText('Finished, unread').tagName).toBe('svg');
    const standing = Array.from(
      container.querySelectorAll('button .font-medium'),
      (label) => label.textContent,
    );
    expect(standing).toStrictEqual(['Untitled chat', 'Pergunta', 'Três']);
  });

  test('[CHSIDC-BUS-U12] the search keeps only the chats whose title or line below says it, with no care for accents nor case; a band left empty goes away', () => {
    document.documentElement.lang = 'pt';
    const unread: Chat = { ...hello, id: 'tres', title: 'Três' };
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ ola: 'working', tres: 'unread' })}
        crew={NOBODY}
        chats={[hello, unread, blank]}
        onOpen={() => {}}
        opened={[]}
        query="  TRES "
      />,
    );
    expect(
      Array.from(container.querySelectorAll('section'), (band) => [
        band.firstElementChild?.textContent,
        ...Array.from(band.querySelectorAll('button'), (button) => button.textContent),
      ]),
    ).toStrictEqual([['Para ler', 'Trêsclaude-opus-5-5']]);
    document.documentElement.lang = 'en';
  });

  test('[CHSIDC-BUS-U13] a search that finds nothing says so; with nothing sought, an empty place says nothing', () => {
    document.documentElement.lang = 'pt';
    const found = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={NOBODY}
        chats={[hello]}
        onOpen={() => {}}
        opened={[]}
        query="zzz"
      />,
    );
    expect(found.container.textContent).toBe('Nenhuma conversa encontrada');
    found.unmount();
    const empty = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={NOBODY}
        chats={[]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    expect(empty.container.textContent).toBe('');
    empty.unmount();
    document.documentElement.lang = 'en';
  });

  test('[CHSIDC-BUS-U08] the archived chats are not listed: they live in the gallery', () => {
    document.documentElement.lang = 'en';
    const archived: Chat = { ...hello, id: 'guardado', title: 'Guardado', archivedAt: 'ontem' };
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={NOBODY}
        chats={[archived, blank]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const view = within(container);
    expect(view.getAllByRole('button').map((button) => button.textContent)).toStrictEqual([
      'Untitled chatgpt-6.2-sol',
    ]);
    expect(view.queryByText('Guardado')).toBe(null);
  });

  test('[CHSIDC-BUS-U04] a conversation with an agent shows its face and name; with a room, its mark and name', () => {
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
        statusOf={statuses()}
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
        statusOf={statuses()}
        chats={[task]}
        crew={{ agents: [REVISOR], rooms: [] }}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const cards = Array.from(container.querySelectorAll('button:not([aria-label])'));
    expect(cards.map((card) => card.textContent)).toStrictEqual(['BuscaRevisor · verbo/busca-t1']);
  });

  test('[CHSIDC-BUS-U06] the face of a chat shows what it is doing: asking, done when unread, idle, and working in the band at the bottom', () => {
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ w: 'working', a: 'approval', u: 'unread' })}
        chats={['w', 'a', 'u', 'i'].map(talk)}
        crew={{ agents: [REVISOR], rooms: [] }}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    expect(
      Array.from(container.querySelectorAll('[data-avatar]'), (avatar) =>
        avatar.getAttribute('data-state'),
      ),
    ).toStrictEqual(['asking', 'done', 'idle', 'working']);
  });

  test('[CHSIDC-BUS-U90] an agent that delegated leads the room: its own face on the main item, what any of them does counting for it, and each delegated agent on its own line in a tree below, which opens it; the chat that called the agent stays apart', () => {
    document.documentElement.lang = 'en';
    const opens: (string | undefined)[] = [];
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ lider: 'approval', dele: 'working' })}
        crew={{ agents: [REVISOR], rooms: [ROOM] }}
        chats={[{ ...talk('dele'), parent: 'lider' }, { ...talk('lider'), parent: 'ola' }, hello]}
        onOpen={(id) => opens.push(id)}
        opened={['dele']}
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Show who works for it' }));
    const items = linesOf(container);
    expect(items.map((button) => button.textContent)).toStrictEqual([
      'OláWaiting for your approval · Room Entrega',
      'Revisor',
      'Oláclaude-opus-5-5',
    ]);
    expect(items.map((button) => button.getAttribute('aria-current'))).toStrictEqual([
      null,
      'page',
      null,
    ]);
    const [main, delegate] = items;
    expect(states(main)).toStrictEqual(['asking']);
    expect(states(delegate)).toStrictEqual(['working']);
    expect(within(container).getByLabelText('Waiting for your approval').tagName).toBe('svg');
    fireEvent.click(within(container).getByText('Revisor'));
    fireEvent.click(within(container).getByText('Waiting for your approval · Room Entrega'));
    expect(opens).toStrictEqual(['dele', 'lider']);
  });

  test('[CHSIDC-BUS-U91] with nobody leading a room the item names who joined, and the branch of the task', () => {
    document.documentElement.lang = 'en';
    const worktree = { path: '/p', branch: 'verbo/tarefa', from: 'main' };
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={{ agents: [REVISOR], rooms: [] }}
        chats={[{ ...talk('dele'), parent: 'lider', worktree }, talk('lider')]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Show who works for it' }));
    expect(linesOf(container).map((button) => button.textContent)).toStrictEqual([
      'OláRevisor · verbo/tarefa',
      'Revisor',
    ]);
  });

  test('[CHSIDC-BUS-U94] the agents of the room start folded under the orchestrator: a button beside it shows them and folds them again', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={{ agents: [REVISOR], rooms: [ROOM] }}
        chats={[{ ...talk('dele'), parent: 'lider' }, talk('lider')]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const view = within(container);
    const shown = () => linesOf(container).map((line) => line.textContent);
    expect(shown()).toStrictEqual(['OláRoom Entrega']);
    fireEvent.click(view.getByRole('button', { name: 'Show who works for it' }));
    expect(shown()).toStrictEqual(['OláRoom Entrega', 'Revisor']);
    fireEvent.click(view.getByRole('button', { name: 'Hide who works for it' }));
    expect(shown()).toStrictEqual(['OláRoom Entrega']);
  });

  test('[CHSIDC-BUS-U95] a chat with subagents in sight starts folded too, with the button to show them; one with nobody under it has no button', () => {
    document.documentElement.lang = 'en';
    const helper: Chat = { ...hello, id: 'parte', subagent: { caller: 'ola', label: 'testes' } };
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={NOBODY}
        chats={[helper, hello, blank]}
        onOpen={() => {}}
        opened={['ola']}
      />,
    );
    const view = within(container);
    expect(view.getAllByRole('button', { name: 'Show who works for it' })).toHaveLength(1);
    const shown = () => linesOf(container).map((line) => line.textContent);
    expect(shown()).toStrictEqual(['Oláclaude-opus-5-5', 'Untitled chatgpt-6.2-sol']);
    fireEvent.click(view.getByRole('button', { name: 'Show who works for it' }));
    expect(shown()).toStrictEqual(['Oláclaude-opus-5-5', 'testes', 'Untitled chatgpt-6.2-sol']);
    fireEvent.click(view.getByRole('button', { name: 'Hide who works for it' }));
    expect(shown()).toStrictEqual(['Oláclaude-opus-5-5', 'Untitled chatgpt-6.2-sol']);
  });

  test('[CHSIDC-BUS-U96] the tree shown stays shown when the sidebar goes away and comes back', () => {
    document.documentElement.lang = 'en';
    const room: Chat[] = [{ ...talk('dele'), parent: 'lider' }, talk('lider')];
    const sidebar = () =>
      render(
        <SidebarComponent
          statusOf={statuses()}
          crew={{ agents: [REVISOR], rooms: [ROOM] }}
          chats={room}
          onOpen={() => {}}
          opened={[]}
        />,
      );
    const first = sidebar();
    fireEvent.click(within(first.container).getByRole('button', { name: 'Show who works for it' }));
    first.unmount();
    const again = sidebar();
    expect(linesOf(again.container).map((line) => line.textContent)).toStrictEqual([
      'OláRoom Entrega',
      'Revisor',
    ]);
    expect(
      within(again.container).getAllByRole('button', { name: 'Hide who works for it' }),
    ).toHaveLength(1);
  });

  test('[CHSIDC-BUS-U97] a delegated agent that finished is read: its line carries no sign of unread, only the orchestrator does', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ lider: 'unread', dele: 'read' })}
        crew={{ agents: [REVISOR], rooms: [ROOM] }}
        chats={[{ ...talk('dele'), parent: 'lider' }, talk('lider')]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Show who works for it' }));
    const [main, delegate] = linesOf(container);
    expect([states(main), states(delegate)]).toStrictEqual([['done'], ['idle']]);
    expect(view.getAllByLabelText('Finished, unread')).toHaveLength(1);
    expect(
      Array.from(container.querySelectorAll('button .font-medium'), (label) => label.textContent),
    ).toStrictEqual(['Olá']);
  });

  test('[CHSIDC-BUS-U98] with the tree folded, the orchestrator is marked while one of its agents is open; shown, only the line of that agent is', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={{ agents: [REVISOR], rooms: [ROOM] }}
        chats={[{ ...talk('dele'), parent: 'lider' }, talk('lider')]}
        onOpen={() => {}}
        opened={['dele']}
      />,
    );
    const current = () => linesOf(container).map((line) => line.getAttribute('aria-current'));
    expect(current()).toStrictEqual(['page']);
    fireEvent.click(within(container).getByRole('button', { name: 'Show who works for it' }));
    expect(current()).toStrictEqual([null, 'page']);
  });

  test('[CHSIDC-BUS-U07] while the agents and rooms of the place have not come, each chat is a sketch of its size', () => {
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ ola: 'working' })}
        crew={{ ...NOBODY, loading: true }}
        chats={[hello, blank]}
        onOpen={() => {}}
        opened={[]}
      />,
    );
    expect(within(container).queryAllByRole('button')).toStrictEqual([]);
    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBe(2);
    expect(container.querySelectorAll('.h-11').length).toBe(2);
  });

  test('[CHSIDC-BUS-U09] subagents hang in a tree under the chat that called them, each with its own line that opens it; their work counts for the chat, and the line below stays the model', () => {
    document.documentElement.lang = 'en';
    const helper: Chat = { ...hello, id: 'parte', subagent: { caller: 'ola', label: 'testes' } };
    const opens: (string | undefined)[] = [];
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ parte: 'working', ola: 'working' })}
        crew={NOBODY}
        chats={[helper, hello]}
        onOpen={(id) => opens.push(id)}
        opened={['parte']}
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Show who works for it' }));
    const items = linesOf(container);
    expect(items.map((button) => button.textContent)).toStrictEqual([
      'Oláclaude-opus-5-5',
      'testes',
    ]);
    expect(items.map((button) => button.getAttribute('aria-current'))).toStrictEqual([
      null,
      'page',
    ]);
    expect(within(container).getAllByLabelText('Working').length).toBe(2);
    fireEvent.click(within(container).getByRole('button', { name: 'Claude Code testes' }));
    expect(opens).toStrictEqual(['parte']);
  });

  test('[CHSIDC-BUS-U11] the tree of subagents has nothing to show while none of them works or waits and neither the chat nor one of them is open', () => {
    document.documentElement.lang = 'en';
    const helper: Chat = { ...hello, id: 'parte', subagent: { caller: 'ola', label: 'testes' } };
    const shown = (opened: readonly string[]) =>
      render(
        <SidebarComponent
          statusOf={statuses()}
          crew={NOBODY}
          chats={[helper, hello]}
          onOpen={() => {}}
          opened={opened}
        />,
      );
    const folded = shown([]);
    expect(
      within(folded.container).queryAllByRole('button', { name: 'Show who works for it' }),
    ).toStrictEqual([]);
    expect(linesOf(folded.container).map((button) => button.textContent)).toStrictEqual([
      'Oláclaude-opus-5-5',
    ]);
    folded.unmount();
    const unfolded = shown(['ola']);
    expect(linesOf(unfolded.container).map((button) => button.textContent)).toStrictEqual([
      'Oláclaude-opus-5-5',
    ]);
    fireEvent.click(
      within(unfolded.container).getByRole('button', { name: 'Show who works for it' }),
    );
    expect(linesOf(unfolded.container).map((button) => button.textContent)).toStrictEqual([
      'Oláclaude-opus-5-5',
      'testes',
    ]);
    unfolded.unmount();
  });

  test('[CHSIDC-BUS-U10] the right click on a chat opens the actions of its task: archive (faded while it cannot) and delete', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    // Só o Olá trabalha (não se arquiva agora).
    const blocked = new Map([['ola', 'Still working: wait or stop it before archiving']]);
    const taskOf = (chat: Chat, members: readonly Chat[]): Task => ({
      archived: false,
      busy: false,
      blocked: blocked.get(chat.id),
      onArchive: (archived) => asked.push(`archive:${chat.id}:${String(archived)}`),
      onRemove: () => asked.push(`remove:${chat.id}:${String(members.length)}`),
    });
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        chats={[hello, { ...blank, title: 'Outro' }]}
        crew={NOBODY}
        onOpen={NOTHING}
        opened={[]}
        taskOf={taskOf}
      />,
    );
    const view = within(container);
    fireEvent.contextMenu(view.getByText('Olá'));
    const menu = within(view.getByRole('menu', { name: 'Olá' }));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toStrictEqual([
      'Archive',
      'Delete chat',
    ]);
    expect(menu.getByRole('menuitem', { name: 'Archive' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(menu.getByRole('menuitem', { name: 'Delete chat' }));
    fireEvent.contextMenu(view.getByText('Outro'));
    const other = within(view.getByRole('menu', { name: 'Outro' }));
    expect(other.getByRole('menuitem', { name: 'Archive' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(other.getByRole('menuitem', { name: 'Delete chat' }));
    expect(asked).toStrictEqual(['remove:ola:0', 'remove:vazio:0']);
  });
  test('[CHSIDC-BUS-U93] an agent with many tasks in the room shows up once, with how many conversations it has; it opens the one that calls the most, and the right click lists them all', () => {
    document.documentElement.lang = 'en';
    const opens: (string | undefined)[] = [];
    const task = (id: string, title: string, second: number): Chat => ({
      ...talk(id),
      title,
      parent: 'lider',
      createdAt: `2026-11-20T10:00:${String(second).padStart(2, '0')}.000Z`,
    });
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({ t2: 'question' })}
        crew={{ agents: [REVISOR], rooms: [ROOM] }}
        chats={[task('t1', 'Um', 1), task('t2', 'Dois', 2), task('t3', 'Três', 3), talk('lider')]}
        onOpen={(id) => opens.push(id)}
        opened={[]}
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Show who works for it' }));
    expect(linesOf(container).map((button) => button.textContent)).toStrictEqual([
      'OláRoom Entrega',
      'Revisor',
    ]);
    expect(view.getByText('×3').tagName).toBe('SPAN');
    expect(within(container).getByLabelText('Waiting for your answer').tagName).toBe('svg');
    fireEvent.click(view.getByText('Revisor'));
    fireEvent.contextMenu(view.getByText('Revisor'));
    const menu = within(view.getByRole('menu', { name: 'Revisor' }));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toStrictEqual([
      'Três',
      'Dois',
      'Um',
    ]);
    fireEvent.click(menu.getByRole('menuitem', { name: 'Um' }));
    expect(opens).toStrictEqual(['t2', 't1']);
  });

  test('[CHSIDC-BUS-U14] a chat of a project shows the PR of its branch beside it: the link opens it, and going over it shows its card', async () => {
    document.documentElement.lang = 'en';
    answeringPull(PULL);
    const { container } = render(
      <SidebarComponent
        statusOf={statuses()}
        crew={NOBODY}
        chats={[{ ...hello, project: '/loja' }, blank]}
        onOpen={NOTHING}
        opened={[]}
      />,
    );
    const view = within(container);
    const link = await view.findByRole('link', { name: 'Open pull request #7' });
    expect(link.getAttribute('href')).toBe('https://github.com/ana/loja/pull/7');
    expect(view.getAllByRole('link')).toHaveLength(1);
    fireEvent.focus(link);
    expect((await within(document.body).findByText('Login com e-mail')).tagName).toBe('P');
  });

  test('[CHSIDC-BUS-U15] with 200 chats, the right click opens the menu of the chat in a single commit that renders only its item (the sidebar reads no status nor task again) and calls nothing on the bridge', () => {
    document.documentElement.lang = 'en';
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(ok({ pull: null }));
    });
    const commits: string[] = [];
    // O que a barra lê ao render: o estado e a tarefa de cada conversa.
    const read: string[] = [];
    const statusOf: StatusOf = (chat) => {
      read.push(`status:${chat.id}`);
      return statuses()(chat);
    };
    const taskOf = (chat: Chat): Task => {
      read.push(`task:${chat.id}`);
      return QUIET;
    };
    const many = Array.from({ length: 200 }, (_, n): Chat => ({
      ...hello,
      id: `conversa-${String(n)}`,
      title: `Conversa ${String(n)}`,
    }));
    const { container } = render(
      <Profiler id="barra" onRender={(_id, phase) => commits.push(phase)}>
        <SidebarComponent
          statusOf={statusOf}
          crew={NOBODY}
          chats={many}
          onOpen={NOTHING}
          opened={[]}
          taskOf={taskOf}
        />
      </Profiler>,
    );
    const view = within(container);
    read.splice(0);
    fireEvent.contextMenu(view.getByText('Conversa 137'));
    const menu = within(view.getByRole('menu', { name: 'Conversa 137' }));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toStrictEqual([
      'Archive',
      'Delete chat',
    ]);
    expect(commits).toStrictEqual(['mount', 'update']);
    expect(read).toStrictEqual([]);
    expect(calls).toStrictEqual([]);
  });

  test('[CHSIDC-BUS-U16] choosing Archive closes the menu and takes the chat out of the sidebar in one commit, before the server answers: the sidebar no longer waits for chats:archive and the read of chats:list (the delay measured)', async () => {
    document.documentElement.lang = 'en';
    const main = deferring();
    const commits: string[] = [];
    const { container } = render(
      <Profiler id="barra" onRender={(_id, phase) => commits.push(phase)}>
        <Wired />
      </Profiler>,
    );
    await waitFor(() => expect(main.calls).toStrictEqual(['chats:list']));
    act(() => main.answer(0, ok({ chats: [hello, { ...blank, title: 'Outro' }], invalid: [] })));
    const view = within(container);
    fireEvent.contextMenu(await view.findByText('Olá'));
    const menu = within(view.getByRole('menu', { name: 'Olá' }));
    expect(commits).toStrictEqual(['mount', 'update', 'update']);
    fireEvent.click(menu.getByRole('menuitem', { name: 'Archive' }));
    expect(commits).toStrictEqual(['mount', 'update', 'update', 'update']);
    expect(view.queryByRole('menu')).toBe(null);
    expect(linesOf(container).map((button) => button.textContent)).toStrictEqual([
      'Outrogpt-6.2-sol',
    ]);
    expect(main.calls).toStrictEqual(['chats:list', 'chats:archive']);
  });
});
