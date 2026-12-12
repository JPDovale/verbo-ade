import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { useContexts } from '../../projects/hooks/use-contexts.hook';
import { usePlace } from '../../projects/hooks/use-place.hook';
import type { ChatsSlot } from '../hooks/use-chat-tiles.hook';
import { useDesk } from '../hooks/use-desk.hook';
import { useTools } from '../hooks/use-tools.hook';
import { FocusModeComponent } from './focus-mode.component';
import { PanelComponent, type PanelProps } from './panel.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** O navegador embutido parado (o painel o relê), sem projeto aberto nem sandbox. */
const QUIET: Record<string, unknown> = {
  'browser:state': ok({ tabs: [], active: null, driven: 0 }),
  'browser:place': ok({ tabs: [], active: null, driven: 0 }),
  'projects:list': ok({ projects: [], invalid: [] }),
  'sandboxes:list': ok({ sandboxes: [] }),
  'projects:folders': ok({ folders: [], primary: null }),
};

/** Os avisos do processo principal que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  localStorage.clear();
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve({ ...HARNESSES, ...QUIET, ...answers }[channel]);
    }),
    bus.subscribe,
  );
  return calls;
}

const runtime: Agent['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { icon: 'hexagon', color: 'cyan' },
  runtime,
  systemPrompt: '',
};
const sirius: Agent = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { icon: 'sun-medium', color: 'amber' },
  runtime,
  systemPrompt: '',
};
const review: Room = {
  slug: 'review',
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [{ from: 'vega', to: 'sirius', kind: 'call' }],
  brief: 'Revisar.',
};

const listed = {
  'agents:list': ok({ agents: [vega, sirius], invalid: [], revisions: {} }),
  'agents:scripts': ok({ scripts: {} }),
  'rooms:list': ok({ rooms: [review], invalid: [], revisions: {} }),
  'connections:list': ok({
    connections: [
      { id: 'personal', provider: 'claude-code', label: 'Pessoal', auth: 'subscription' },
    ],
  }),
  // O catálogo de MCPs do editor de agente pergunta os servidores da conta.
  'connections:mcps': ok({ id: 'personal', servers: [] }),
};

/** O texto do cabeçalho de cada janela à mostra (sem as abas escondidas), na ordem. */
function windowsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('header'))
    .filter((header) => header.closest('[hidden]') === null)
    .map((header) => header.textContent);
}

/**
 * A seção como o app a monta: com as mesas de trabalho e o lugar escolhido dele, e as janelas do
 * lugar como a barra de atividades as oferece; os contextos em que um agente mexeu no navegador ficam
 * embaixo.
 */
function Harness(
  props: Omit<PanelProps, 'desk' | 'place'> & { readonly library?: readonly Chat[] | undefined },
) {
  const { library, ...rest } = props;
  const place = usePlace();
  const contexts = useContexts(place);
  const desk = useDesk(place.key, { contexts, chats: library, sandboxes: place.sandboxes });
  const tools = useTools(place.group, desk.tiles);
  return (
    <>
      {tools.map((tool) => (
        <IconButton
          icon={tool.icon}
          key={tool.label}
          label={tool.label}
          onPress={() => desk.tiles.open(tool.context)}
        />
      ))}
      <PanelComponent {...rest} desk={desk} place={place} />
      <output>{desk.browsing.join(',')}</output>
    </>
  );
}

/**
 * A seção, montada o tempo todo, e ao lado o interruptor que muda a chave do modo foco
 * (`useFocusMode`): a troca chega à seção sem desmontá-la.
 */
function Focusing(props: Omit<PanelProps, 'desk' | 'place'>) {
  return (
    <>
      <FocusModeComponent />
      <Harness {...props} />
    </>
  );
}

/** As abas das faixas à mostra (sem as das janelas escondidas). */
function visibleTabs(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>('div[draggable] > button:first-child'),
  ).filter((tab) => tab.closest('[hidden]') === null);
}

/** As abas das faixas à mostra, como `nome:page se é a da vez:se se arrasta`. */
function stripOf(container: HTMLElement) {
  return visibleTabs(container).map((tab) =>
    [
      tab.title,
      tab.getAttribute('aria-current'),
      tab.parentElement?.getAttribute('draggable'),
    ].join(':'),
  );
}

/** A aba à mostra com o nome dado. */
function tabOf(container: HTMLElement, label: string): HTMLElement {
  return visibleTabs(container).find((tab) => tab.title === label) ?? container;
}

const SHOP = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };

/** Um chat da Pessoal, que usa o navegador. */
const CHAT: Chat = {
  id: 'conferir',
  title: 'Conferir',
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  createdAt: '2026-12-01T09:00:00.000Z',
};

/** A aba que o chat abriu no navegador. */
const TAB = {
  id: 'b1',
  url: 'http://localhost:5173/',
  title: 'Loja',
  loading: false,
  back: false,
  forward: false,
  owner: { chat: 'conferir', title: 'Conferir' },
};

/**
 * Os chats "ola" e "outro", abertos pela barra, cada um com o título `Chat <id>`: a janela desenha a
 * faixa das abas dela, um botão de fechar e o texto `janela:<id>`, e anota cada vez que é desenhada.
 */
function twoChats(drawn: (string | undefined)[]): ChatsSlot {
  return {
    renderSection: ({ open }) => (
      <>
        <button onClick={() => open('ola')} type="button">
          abrir ola
        </button>
        <button onClick={() => open('outro')} type="button">
          abrir outro
        </button>
      </>
    ),
    renderWindow: (tile) => {
      drawn.push(tile.chat);
      return (
        <>
          {tile.moves?.tabs}
          <p>{`janela:${tile.chat ?? 'nova'}`}</p>
          <button onClick={tile.close} type="button">{`fechar ${tile.chat ?? 'nova'}`}</button>
        </>
      );
    },
    titleOf: (id) => `Chat ${id}`,
  };
}

/**
 * Abre "ola" e depois "outro", esperando cada janela aparecer: devolve quantas vezes as janelas
 * tinham sido desenhadas quando "outro" começou a abrir.
 */
async function openTwo(
  view: ReturnType<typeof within>,
  drawn: readonly (string | undefined)[],
): Promise<number> {
  fireEvent.click(await view.findByRole('button', { name: 'abrir ola' }));
  await view.findByText('janela:ola');
  const before = drawn.length;
  fireEvent.click(view.getByRole('button', { name: 'abrir outro' }));
  await view.findByText('janela:outro');
  return before;
}

/** Abre a galeria da pasta pessoal e espera os agentes dela. */
async function gallery(view: ReturnType<typeof within>): Promise<void> {
  fireEvent.click(await view.findByRole('button', { name: 'Agents and rooms of Personal' }));
  await view.findByRole('button', { name: 'Revisora Opus 5.5 · Vega' });
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('PanelComponent', () => {
  test('[PANE0-BUS-U01] opens on the welcome; the sidebar shows only the chosen place (the personal folder), with no agents nor rooms', async () => {
    mainAnswering(listed);
    const { container } = render(<Harness onConnect={() => {}} collapsed={false} />);
    const view = within(container);
    expect(await view.findByText('Welcome to Verbo ADE')).toBeInstanceOf(HTMLParagraphElement);
    await view.findByRole('button', { name: 'Agents and rooms of Personal' });
    expect(windowsOf(container)).toStrictEqual(['Verbo ADE']);
    expect(view.getByRole('button', { name: 'Create a new agent' }).tagName).toBe('BUTTON');
    expect(view.getByRole('navigation', { name: 'Conversations' }).textContent).toBe('New context');
  });

  test('[PANE0-BUS-U10] a window with a single tab has the strip of tabs too, like the windows with many', async () => {
    mainAnswering(listed);
    const { container } = render(<Harness onConnect={() => {}} collapsed={false} />);
    const view = within(container);
    await view.findByText('Welcome to Verbo ADE');
    expect(
      Array.from(container.querySelectorAll('[aria-current="page"]'), (tab) => tab.textContent),
    ).toStrictEqual(['Verbo ADE']);
  });

  test('[PANE0-BUS-U02] the gallery opens in the main window, and an agent or a room of it opens beside, keeping the gallery', async () => {
    mainAnswering(listed);
    const { container } = render(<Harness onConnect={() => {}} collapsed={false} />);
    const view = within(container);
    await gallery(view);
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
    fireEvent.click(view.getByRole('button', { name: 'Revisora Opus 5.5 · Vega' }));
    // A janela nova lê os agentes do lugar dela.
    await waitFor(() =>
      expect(windowsOf(container)).toStrictEqual(['Agents and rooms', 'Revisora']),
    );
    await gallery(view);
    fireEvent.click(view.getByRole('button', { name: 'Revisão' }));
    await waitFor(() =>
      expect(windowsOf(container)).toStrictEqual(['Agents and rooms', 'Revisora', 'Revisão']),
    );
    expect(view.getByText('Revisar.').tagName).toBe('P');
  });

  test('[PANE0-BUS-U03] creating from the welcome swaps that same window; closing it brings the welcome back', async () => {
    mainAnswering(listed);
    const { container } = render(
      <Harness onConnect={() => {}} collapsed={false} random={() => 0} />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Create a new agent' }));
    expect(windowsOf(container)).toStrictEqual(['New agentAcamarPersonal']);
    expect(view.queryByRole('button', { name: 'New agent Acamar' })).toBe(null);
    expect(view.getByText('New agent', { selector: 'p' }).tagName).toBe('P');
    fireEvent.click(view.getAllByRole('button', { name: 'Close' })[0] ?? container);
    expect(windowsOf(container)).toStrictEqual(['Verbo ADE']);
    expect(view.queryByRole('button', { name: 'New agent Acamar' })).toBe(null);
  });

  test('[PANE0-BUS-U04] a created agent opens in its window and joins the gallery', async () => {
    const answers: Record<string, unknown> = { ...listed, 'agents:save': ok(vega) };
    const calls = mainAnswering(answers);
    const { container } = render(
      <Harness onConnect={() => {}} collapsed={false} random={() => 0} />,
    );
    const view = within(container);
    await view.findByRole('button', { name: 'Agents and rooms of Personal' });
    fireEvent.click(view.getByRole('button', { name: 'Create a new agent' }));
    const acamar: Agent = { ...vega, slug: 'acamar', name: 'Acamar', codename: 'Acamar' };
    answers['agents:list'] = ok({ agents: [acamar, vega, sirius], invalid: [], revisions: {} });
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Acamar' } });
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Acamar']));
    expect(calls.filter((call) => call.channel === 'agents:save')).toHaveLength(1);
    await gallery(view);
    expect(view.getByRole('button', { name: 'Acamar Opus 5.5 · Acamar' })).toBeInstanceOf(
      HTMLButtonElement,
    );
  });

  test('[PANE0-BUS-U05] a new room starts with the first agent; created, it opens; deleted, its window closes', async () => {
    const answers: Record<string, unknown> = {
      ...listed,
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
      'rooms:save': ok(review),
      'rooms:remove': ok({ slug: 'review' }),
    };
    mainAnswering(answers);
    const { container } = render(<Harness onConnect={() => {}} collapsed={false} />);
    const view = within(container);
    await gallery(view);
    fireEvent.click(view.getByRole('button', { name: 'New room' }));
    fireEvent.change(await view.findByLabelText('Room name'), { target: { value: 'Review' } });
    expect(windowsOf(container)).toStrictEqual(['ReviewPersonal']);
    expect(view.getAllByRole('button', { name: 'Take out' })).toHaveLength(1);
    answers['rooms:list'] = ok({ rooms: [review], invalid: [], revisions: {} });
    fireEvent.click(view.getByRole('button', { name: 'Create room' }));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Revisão']));
    fireEvent.click(view.getByRole('button', { name: 'Delete room' }));
    expect(windowsOf(container)).toStrictEqual(['Verbo ADE']);
  });

  test('[PANE0-BUS-U07] with many windows, one dropped onto another lands on the side under the pointer', async () => {
    mainAnswering(listed);
    const { container } = render(
      <Harness onConnect={() => {}} collapsed={false} random={() => 0} />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Create a new agent' }));
    await gallery(view);
    fireEvent.click(view.getByRole('button', { name: 'Revisora Opus 5.5 · Vega' }));
    await waitFor(() =>
      expect(windowsOf(container)).toStrictEqual([
        'New agentAcamarPersonal',
        'Agents and rooms',
        'Revisora',
      ]),
    );
    const headers = container.querySelectorAll('header');
    fireEvent.dragStart(headers[0] ?? container, { dataTransfer: { effectAllowed: '' } });
    fireEvent.drop(headers[2]?.parentElement ?? container);
    expect(windowsOf(container)).toStrictEqual([
      'Agents and rooms',
      'Revisora',
      'New agentAcamarPersonal',
    ]);
  });

  test('[PANE0-BUS-U06] collapsed, only the windows show; and a failed read is said in the main window', async () => {
    mainAnswering({
      ...listed,
      'agents:list': fail({ code: 'unreadable', message: 'Sem pasta.' }),
      'agents:scripts': ok({ scripts: {} }),
    });
    const { container } = render(<Harness onConnect={() => {}} collapsed />);
    const view = within(container);
    expect((await view.findByText('Could not read the agents.')).className).toBe(
      'text-sm text-danger',
    );
    expect(view.queryByRole('navigation')).toBe(null);
  });

  test('[PANE0-BUS-U08] with chats, the sidebar is the Conversations section of the chosen place, its new conversation button starts one, and a chat opens in its window', async () => {
    mainAnswering(listed);
    const opened: (readonly (string | undefined)[])[] = [];
    const chats: ChatsSlot = {
      renderSection: ({ opened: current, open }) => {
        opened.push(current);
        return (
          <button onClick={() => open('ola')} type="button">{`chats:${current.length}`}</button>
        );
      },
      renderWindow: (tile) => <p>{`janela:${tile.chat ?? 'nova'}`}</p>,
    };
    const { container } = render(<Harness chats={chats} collapsed={false} onConnect={() => {}} />);
    const view = within(container);
    const start = await view.findByRole('button', { name: 'New conversation' });
    const sections = view
      .getByRole('navigation', { name: 'Conversations' })
      .firstElementChild?.querySelectorAll('section');
    expect(Array.from(sections ?? [], (section) => section.textContent)).toStrictEqual([
      'New conversationSearchNew contextchats:0',
      'New conversationSearchNew context',
    ]);
    fireEvent.click(start);
    expect(view.getByText('janela:nova').tagName).toBe('P');
    expect(opened.at(-1)).toStrictEqual([undefined]);
    fireEvent.click(view.getByText('chats:1'));
    expect(view.getByText('janela:ola').tagName).toBe('P');
  });

  test('[PANE0-BUS-U17] a chat that opens beside, and tells the name of its tab, draws the window already open only once, for the new layout; the strips show the names told', async () => {
    mainAnswering(listed);
    const drawn: (string | undefined)[] = [];
    const { container } = render(
      <Harness chats={twoChats(drawn)} collapsed={false} onConnect={() => {}} />,
    );
    const view = within(container);
    const before = await openTwo(view, drawn);
    expect(drawn.slice(before)).toStrictEqual(['ola', 'outro']);
    expect(view.getByText('janela:ola').tagName).toBe('P');
    expect(view.getByText('Chat ola').textContent).toBe('Chat ola');
    expect(view.getByText('Chat outro').textContent).toBe('Chat outro');
  });

  test('[PANE0-BUS-U18] a chat window that closes draws the window still open only once, for the new layout, and its tab leaves the strips', async () => {
    mainAnswering(listed);
    const drawn: (string | undefined)[] = [];
    const { container } = render(
      <Harness chats={twoChats(drawn)} collapsed={false} onConnect={() => {}} />,
    );
    const view = within(container);
    await openTwo(view, drawn);
    const before = drawn.length;
    fireEvent.click(view.getByRole('button', { name: 'fechar outro' }));
    await waitFor(() => expect(view.queryByText('janela:outro')).toBe(null));
    expect(drawn.slice(before)).toStrictEqual(['ola']);
    expect(view.getByText('Chat ola').textContent).toBe('Chat ola');
    expect(view.queryByText('Chat outro')).toBe(null);
  });

  test('[PANE0-BUS-U09] with no account connected, the welcome asks to connect one', async () => {
    const connects: string[] = [];
    mainAnswering({ ...listed, 'connections:list': ok({ connections: [] }) });
    const { container } = render(
      <Harness collapsed={false} onConnect={() => connects.push('connect')} />,
    );
    fireEvent.click(await within(container).findByRole('button', { name: 'Connect an account' }));
    expect(connects).toStrictEqual(['connect']);
  });

  test('[PANE0-BUS-U11] an agent of the current context moves the browser: its window opens', async () => {
    const answers: Record<string, unknown> = { ...listed };
    mainAnswering(answers);
    const { container } = render(
      <Harness collapsed={false} library={[CHAT]} onConnect={() => {}} />,
    );
    const view = within(container);
    await view.findByText('Welcome to Verbo ADE');
    answers['browser:state'] = ok({ tabs: [TAB], active: 'b1', driven: 1 });
    answers['browser:place'] = answers['browser:state'];
    act(() => bus.emit(browserEvents.changed.channel, {}));
    expect(await view.findByText('used by Conferir')).toBeInstanceOf(HTMLSpanElement);
    expect(container.querySelector('output')?.textContent).toBe('');
  });

  test('[PANE0-BUS-U12] an agent of another context moves the browser: no window opens, and the tab of its context gets the sign', async () => {
    const answers: Record<string, unknown> = {
      ...listed,
      'projects:list': ok({ projects: [SHOP], invalid: [] }),
    };
    mainAnswering(answers);
    const { container } = render(
      <Harness
        collapsed={false}
        library={[{ ...CHAT, project: SHOP.path }]}
        onConnect={() => {}}
      />,
    );
    const view = within(container);
    await view.findByText('Welcome to Verbo ADE');
    answers['browser:state'] = ok({ tabs: [TAB], active: 'b1', driven: 1 });
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await waitFor(() => expect(container.querySelector('output')?.textContent).toBe(SHOP.path));
    expect(view.queryByText('used by Conferir')).toBe(null);
    expect(view.getByText('Welcome to Verbo ADE').tagName).toBe('P');
  });

  test('[PANE0-BUS-U13] an agent whose chat was deleted, or whose owner is not known yet, opens nothing and marks nothing', async () => {
    const answers: Record<string, unknown> = { ...listed };
    mainAnswering(answers);
    const deleted = render(<Harness collapsed={false} library={[]} onConnect={() => {}} />);
    await within(deleted.container).findByText('Welcome to Verbo ADE');
    answers['browser:state'] = ok({ tabs: [TAB], active: 'b1', driven: 1 });
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await act(() => Promise.resolve());
    expect(within(deleted.container).queryByText('used by Conferir')).toBe(null);
    expect(deleted.container.querySelector('output')?.textContent).toBe('');
    deleted.unmount();
    answers['browser:state'] = QUIET['browser:state'];
    mainAnswering(answers);
    const unknown = render(<Harness collapsed={false} onConnect={() => {}} />);
    await within(unknown.container).findByText('Welcome to Verbo ADE');
    answers['browser:state'] = ok({ tabs: [TAB], active: 'b1', driven: 2 });
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await act(() => Promise.resolve());
    expect(within(unknown.container).queryByText('used by Conferir')).toBe(null);
    expect(unknown.container.querySelector('output')?.textContent).toBe('');
  });

  test('[PANE0-BUS-U14] in focus mode only one of two windows shows, with no divider and nothing to drag; its strip has the tabs of both, and pressing one of the other window shows it; off, both are side by side again', async () => {
    mainAnswering(listed);
    const { container } = render(<Focusing collapsed={false} onConnect={() => {}} />);
    const view = within(container);
    await gallery(view);
    fireEvent.click(view.getByRole('button', { name: 'Revisora Opus 5.5 · Vega' }));
    await waitFor(() =>
      expect(windowsOf(container)).toStrictEqual(['Agents and rooms', 'Revisora']),
    );
    expect(view.getAllByRole('separator', { name: 'Drag to resize' })).toHaveLength(1);
    expect(stripOf(container)).toStrictEqual(['Agents and rooms:page:true', 'Revisora:page:true']);
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('on');
    expect(windowsOf(container)).toStrictEqual(['Revisora']);
    expect(view.queryAllByRole('separator', { name: 'Drag to resize' })).toHaveLength(0);
    expect(stripOf(container)).toStrictEqual(['Agents and rooms::false', 'Revisora:page:false']);
    expect(
      Array.from(container.querySelectorAll('header'), (header) =>
        header.getAttribute('draggable'),
      ),
    ).toStrictEqual(['false', 'false']);
    fireEvent.click(tabOf(container, 'Agents and rooms'));
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
    expect(stripOf(container)).toStrictEqual(['Agents and rooms:page:false', 'Revisora::false']);
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('off');
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms', 'Revisora']);
    expect(view.getAllByRole('separator', { name: 'Drag to resize' })).toHaveLength(1);
  });

  test('[PANE0-BUS-U15] with the section mounted, in focus mode opening shows a tab of the same window; what was typed in the tab it hid stays, the same field, also turning the mode off and on', async () => {
    mainAnswering(listed);
    const { container } = render(
      <Focusing collapsed={false} onConnect={() => {}} random={() => 0} />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    fireEvent.click(await view.findByRole('button', { name: 'Create a new agent' }));
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Rascunho' } });
    const field = view.getByDisplayValue('Rascunho');
    await gallery(view);
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
    expect(view.getByDisplayValue('Rascunho').closest('[hidden]')?.tagName).toBe('DIV');
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    fireEvent.click(tabOf(container, 'New agent'));
    expect(view.getByDisplayValue('Rascunho').closest('[hidden]')).toBe(null);
    expect(view.getByDisplayValue('Rascunho')).toBe(field);
  });

  test('[PANE0-BUS-U16] in focus mode a maximized window kept in the layout does not collapse the sidebar and no window maximizes; off, it is back as it was', async () => {
    mainAnswering(listed);
    const { container } = render(<Focusing collapsed={false} onConnect={() => {}} />);
    const view = within(container);
    await gallery(view);
    fireEvent.click(view.getByRole('button', { name: 'Revisora Opus 5.5 · Vega' }));
    await waitFor(() =>
      expect(windowsOf(container)).toStrictEqual(['Agents and rooms', 'Revisora']),
    );
    fireEvent.click(view.getAllByRole('button', { name: 'Maximize' })[0] ?? container);
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
    expect(view.queryByRole('navigation', { name: 'Conversations' })).toBe(null);
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
    expect(view.getByRole('navigation', { name: 'Conversations' }).tagName).toBe('NAV');
    expect(view.queryAllByRole('button', { name: 'Restore' })).toHaveLength(0);
    expect(view.queryAllByRole('button', { name: 'Maximize' })).toHaveLength(0);
    fireEvent.click(view.getByRole('switch', { name: 'Focus mode' }));
    expect(view.queryByRole('navigation', { name: 'Conversations' })).toBe(null);
    expect(view.getAllByRole('button', { name: 'Restore' })).toHaveLength(1);
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
  });
});
