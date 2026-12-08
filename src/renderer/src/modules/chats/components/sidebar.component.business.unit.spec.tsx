import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Task } from '../hooks/use-task.hook';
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

/** Um PR do chat `leader`, com um fechamento no dia dado. */
function pullOf(number: number, verdict: 'open' | 'accepted' | 'closed', day: string) {
  const url = `https://github.com/ana/loja/pull/${String(number)}`;
  return {
    chat: 'leader',
    project: '/loja',
    url,
    openedByAgent: true,
    verdict,
    events: [
      {
        version: 1 as const,
        pullRequest: url,
        at: `2026-11-${day}T12:00:00Z`,
        kind: 'closed' as const,
        evidence: url,
      },
    ],
  };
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
    const abandoned: Chat = {
      ...hello,
      id: 'velha',
      title: 'Velha',
      createdAt: '2026-11-26T07:00:00.000Z',
      abandonedAt: '2026-11-26T07:30:00.000Z',
    };
    const { container } = render(
      <SidebarComponent
        statusOf={statuses({
          vazio: 'approval',
          q: 'question',
          ola: 'working',
          tres: 'unread',
          velha: 'abandoned',
        })}
        crew={NOBODY}
        chats={[unread, hello, abandoned, question, asking]}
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
      ['Recent', 'VelhaAbandoned · claude-opus-5-5'],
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
    expect(linesOf(container).map((button) => button.textContent)).toStrictEqual([
      'OláRevisor · verbo/tarefa',
      'Revisor',
    ]);
  });

  test('[CHSIDC-BUS-U92] a delegate’s open PR appears beside the room and stays after it ends, drawn as merged or closed', () => {
    document.documentElement.lang = 'en';
    const url = 'https://github.com/ana/loja/pull/7';
    const base = {
      statusOf: statuses(),
      crew: NOBODY,
      chats: [talk('leader'), { ...talk('delegate'), parent: 'leader' }],
      onOpen: () => {},
      opened: [],
    };
    const pull = {
      chat: 'delegate',
      project: '/loja',
      url,
      openedByAgent: true,
      verdict: 'open' as const,
      events: [],
    };
    const { container, rerender } = render(
      <SidebarComponent {...base} pulls={new Map([['delegate', [pull]]])} />,
    );
    const view = within(container);
    const label = 'Open pull request #7';
    expect(view.getByRole('link', { name: label }).getAttribute('href')).toBe(url);
    expect(view.getByRole('link', { name: label }).textContent).toBe('');
    expect(linesOf(container).map((button) => button.textContent)).toStrictEqual([
      'Olárevisor',
      'Olá',
    ]);
    const iconOf = (): string | null | undefined =>
      view
        .getByRole('link', { name: label })
        .querySelector('[data-icon]')
        ?.getAttribute('data-icon');
    expect(iconOf()).toBe('pull');
    rerender(
      <SidebarComponent
        {...base}
        pulls={new Map([['delegate', [{ ...pull, verdict: 'observing' as const }]]])}
      />,
    );
    expect(iconOf()).toBe('merged');
    rerender(
      <SidebarComponent
        {...base}
        pulls={new Map([['delegate', [{ ...pull, verdict: 'closed' as const }]]])}
      />,
    );
    expect(iconOf()).toBe('closedPull');
  });

  test('[CHSIDC-BUS-U93] with several PRs, the open one wins; without one open, the one that moved last', () => {
    document.documentElement.lang = 'en';
    const base = {
      statusOf: statuses(),
      crew: NOBODY,
      chats: [talk('leader')],
      onOpen: () => {},
      opened: [],
    };
    const merged = pullOf(1, 'accepted', '20');
    const closed = pullOf(2, 'closed', '25');
    const { container, rerender } = render(
      <SidebarComponent
        {...base}
        pulls={new Map([['leader', [merged, pullOf(3, 'open', '10'), closed]]])}
      />,
    );
    const view = within(container);
    const shown = (): string[] =>
      view.getAllByRole('link').map((link) => link.getAttribute('href') ?? '');
    expect(shown()).toStrictEqual(['https://github.com/ana/loja/pull/3']);
    rerender(<SidebarComponent {...base} pulls={new Map([['leader', [merged, closed]]])} />);
    expect(shown()).toStrictEqual(['https://github.com/ana/loja/pull/2']);
  });

  test('[CHSIDC-BUS-U94] a button beside the orchestrator folds the agents of the room and shows them again', () => {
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
    expect(shown()).toStrictEqual(['OláRoom Entrega', 'Revisor']);
    fireEvent.click(view.getByRole('button', { name: 'Hide who works for it' }));
    expect(shown()).toStrictEqual(['OláRoom Entrega']);
    fireEvent.click(view.getByRole('button', { name: 'Show who works for it' }));
    expect(shown()).toStrictEqual(['OláRoom Entrega', 'Revisor']);
  });

  test('[CHSIDC-BUS-U95] a chat with subagents in sight folds them too; one with nobody under it has no button to fold', () => {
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
    expect(view.getAllByRole('button', { name: 'Hide who works for it' })).toHaveLength(1);
    expect(container.textContent).toContain('testes');
    fireEvent.click(view.getByRole('button', { name: 'Hide who works for it' }));
    expect(container.textContent).not.toContain('testes');
    fireEvent.click(view.getByRole('button', { name: 'Show who works for it' }));
    expect(container.textContent).toContain('testes');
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

  test('[CHSIDC-BUS-U11] the tree of subagents folds while none of them works or waits and neither the chat nor one of them is open', () => {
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
    expect(linesOf(folded.container).map((button) => button.textContent)).toStrictEqual([
      'Oláclaude-opus-5-5',
    ]);
    folded.unmount();
    const unfolded = shown(['ola']);
    expect(linesOf(unfolded.container).map((button) => button.textContent)).toStrictEqual([
      'Oláclaude-opus-5-5',
      'testes',
    ]);
    unfolded.unmount();
  });

  test('[CHSIDC-BUS-U10] the right click on a chat opens the actions of its task: conclude, abandon, archive (faded while it cannot) and delete', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    // Só o Olá itera (pode ser concluído) e tem um PR aberto (não se arquiva agora).
    const blocked = new Map([['ola', 'Has an open pull request: archive it after the merge']]);
    const concluding = new Map([
      ['ola', (concluded: boolean) => asked.push(`conclude:ola:${String(concluded)}`)],
    ]);
    const taskOf = (chat: Chat, members: readonly Chat[]): Task => ({
      abandoned: false,
      archived: false,
      concluded: false,
      busy: false,
      blocked: blocked.get(chat.id),
      onAbandon: (abandoned) => asked.push(`abandon:${chat.id}:${String(abandoned)}`),
      onArchive: (archived) => asked.push(`archive:${chat.id}:${String(archived)}`),
      onConclude: concluding.get(chat.id),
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
      'Mark task as concluded',
      'Abandon task',
      'Archive',
      'Delete chat',
    ]);
    expect(menu.getByRole('menuitem', { name: 'Archive' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(menu.getByRole('menuitem', { name: 'Mark task as concluded' }));
    fireEvent.contextMenu(view.getByText('Outro'));
    const other = within(view.getByRole('menu', { name: 'Outro' }));
    expect(other.queryByRole('menuitem', { name: 'Mark task as concluded' })).toBe(null);
    fireEvent.click(other.getByRole('menuitem', { name: 'Delete chat' }));
    expect(asked).toStrictEqual(['conclude:ola:true', 'remove:vazio:0']);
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
});
