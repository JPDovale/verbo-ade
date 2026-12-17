import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { projectsContract } from '../../../../../shared/contracts/projects.contract';
import { remotesContract, remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { AppView } from './app.view';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/**
 * O que a moldura relê sozinha: o navegador embutido (sem abas nem agente mexendo nele) e a
 * atualização do app (nada novo).
 */
const QUIET: Record<string, unknown> = {
  'browser:state': ok({ tabs: [], active: null, driven: 0 }),
  'browser:place': ok({ tabs: [], active: null, driven: 0 }),
  'updates:state': ok({
    status: 'idle',
    current: '1.0.0',
    version: null,
    progress: null,
    detail: null,
  }),
};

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
  );
  return calls;
}

const answers = {
  'window:state': ok({ maximized: false }),
  'settings:appearance': ok({ theme: 'nord' }),
  'settings:theme': ok({ theme: 'dracula' }),
  'code-host:describe': ok({ id: 'github', label: 'GitHub', mcp: null }),
  'code-host:list': ok({ accounts: [] }),
  'settings:language': ok({ theme: 'nord', language: 'pt' }),
  'connections:list': ok({ connections: [] }),
  'agents:list': ok({ agents: [], invalid: [], revisions: {} }),
  'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
  'chats:list': ok({ chats: [], invalid: [] }),
  'projects:list': ok({ projects: [], invalid: [] }),
  'settings:composer': ok({}),
  'connections:usage': ok({ accounts: [] }),
  'machine:usage': fail({ code: 'io-failed', message: 'sem /proc' }),
  'chats:activity': ok({ working: [], asking: [], approving: [], unread: [] }),
  'sandboxes:list': ok({ sandboxes: [] }),
  'tests:list': ok({ parallel: 0, suites: [], runs: [], total: 0 }),
  'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
  'projects:folders': ok({ folders: [], primary: null }),
  'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
};

const CHAT_RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;

const STAGE = 'flex mr-2 mb-2 min-w-0 flex-1 flex-row';

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

const SHOP = '/home/ana/loja';

/** Um chat da pasta dada (a Pessoal, sem ela). */
function chatOf(id: string, title: string, project?: string) {
  return { id, title, runtime: CHAT_RUNTIME, createdAt: '2026-11-27T09:00:00.000Z', project };
}

/** O que o app relê com a loja aberta, os chats dados e um sandbox da loja (o login). */
function withShop(chats: readonly unknown[], extra: Record<string, unknown> = {}) {
  return mainAnswering({
    ...answers,
    'projects:list': ok({ projects: [{ path: SHOP, name: 'Loja', person: 'ana' }], invalid: [] }),
    'chats:list': ok({ chats, invalid: [] }),
    'sandboxes:recipe': ok({ text: 'version: 1\n', suggested: '' }),
    'sandboxes:list': ok({
      sandboxes: [
        {
          id: 'login',
          kind: 'sandbox',
          project: SHOP,
          name: 'Login',
          path: '/home/ana/.verbo-ade/sandboxes/login',
          from: 'main',
          branch: 'sandbox/login',
          ports: {},
          status: 'stopped',
          url: null,
          error: null,
        },
      ],
    }),
    ...extra,
  });
}

/** O texto do cabeçalho de cada janela à mostra (sem as das mesas e abas escondidas), na ordem. */
function windowsOf(container: HTMLElement): (string | null)[] {
  return Array.from(container.querySelectorAll('header'))
    .filter((header) => header.closest('[hidden]') === null)
    .map((header) => header.textContent);
}

/** As marcas de uma máquina com um contexto marcado, como o processo principal as diz. */
function marked(machine: string, key: string, status: string) {
  return { machine, status, contexts: [{ key, status }] };
}

const GB = 1024 ** 3;
const USAGE = { cpu: 40, cores: 4, memory: { used: 2 * GB, total: 8 * GB } };
const SERVER = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

/** Esta máquina e uma remota conectada, como o processo principal as diz. */
const HERE = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: SERVER,
  usage: USAGE,
  focused: true,
} as const;
const FARM = {
  ...HERE,
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  focused: false,
} as const;

const API = { path: '/srv/api', name: 'API', person: 'ana' };

/** O que cada máquina responde: a local tem a loja e um chat; a fazenda, a API e outro chat. */
const WORLDS: Record<string, Record<string, unknown>> = {
  local: {
    'projects:list': ok({ projects: [{ path: SHOP, name: 'Loja', person: 'ana' }], invalid: [] }),
    'chats:list': ok({ chats: [chatOf('um', 'Chat daqui')], invalid: [] }),
    'sandboxes:recipe': ok({ text: 'version: 1\n', suggested: '' }),
  },
  fazenda: {
    'projects:list': ok({ projects: [API], invalid: [] }),
    'chats:list': ok({ chats: [chatOf('um', 'Chat de lá', '/srv/api')], invalid: [] }),
    'sandboxes:recipe': ok({ text: 'version: 1\n', suggested: '' }),
    'projects:add': ok(API),
  },
};

/** As pastas da fazenda, pelo caminho pedido (sem ele, a pasta pessoal de lá). */
const FOLDERS: Record<string, unknown> = {
  '': ok({
    path: '/home/ana',
    parent: '/home',
    folders: [{ name: 'api', path: '/home/ana/api', repository: true }],
    truncated: false,
  }),
  '/home/ana/api': ok({
    path: '/home/ana/api',
    parent: '/home/ana',
    folders: [],
    truncated: false,
  }),
};

/**
 * A ponte com várias máquinas: o processo principal diz as máquinas (trocáveis em `world`, cada uma
 * com o foco que ele guarda) e as marcas delas (as de `marks`, mudáveis), as chamadas dos outros contratos respondem o que é da em foco (e a
 * troca empurra `host:restored`), e os projetos de cada uma vêm sem trocar o foco. A latência é a de
 * `held` (sem espera, até um caso trocá-la): `remotes:focus` espera `held.focus`, e as respostas da em
 * foco, `held.world`. Começa sem nenhum app na tela: os dos casos de antes dividiriam com este os
 * recursos já lidos, e o que é de uma máquina não sairia da memória na troca.
 */
function fleetOf(machines: readonly Readonly<Record<string, unknown>>[], marks: unknown[] = []) {
  cleanup();
  localStorage.clear();
  const calls: Call[] = [];
  const bus = new Bus();
  const world = { machines };
  const main = { focused: 'local' };
  const held = { focus: Promise.resolve(), world: Promise.resolve() };
  const own: Record<string, (input: unknown) => unknown> = {
    'remotes:overview': () =>
      ok({
        machines: world.machines.map((machine) => ({
          ...machine,
          focused: machine['id'] === main.focused,
        })),
      }),
    'remotes:focus': (input) =>
      held.focus.then(() => {
        main.focused = remotesContract.focus.input.parse(input).machine;
        bus.emit(hostEvents.restored.channel, {});
        return ok({ machine: main.focused });
      }),
    'remotes:reconnect': (input) => ok(remotesContract.reconnect.input.parse(input)),
    'remotes:marks': () => ok({ machines: [...marks] }),
    'remotes:projects': (input) =>
      WORLDS[remotesContract.projects.input.parse(input).machine]?.['projects:list'],
    'projects:browse': (input) => FOLDERS[projectsContract.browse.input.parse(input).path ?? ''],
  };
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel, input) => {
      calls.push({ channel, input });
      const answer = { ...HARNESSES, ...QUIET, ...answers, ...WORLDS[main.focused] }[channel];
      return Promise.resolve(own[channel]?.(input) ?? held.world.then(() => answer));
    }),
    bus.subscribe,
  );
  /** As máquinas passam a ser estas, e o processo principal avisa as janelas. */
  const place = (next: readonly Readonly<Record<string, unknown>>[]): void => {
    world.machines = next;
    act(() => bus.emit(remotesEvents.changed.channel, {}));
  };
  return { calls, bus, world, held, marks, place };
}

/** O app na tela, com as buscas dentro dele. */
function opened() {
  const { container } = render(<AppView />);
  return { container, view: within(container) };
}

/** A ponte com as máquinas dadas, e só as chamadas anotadas. */
function fleetAnswering(machines: readonly Readonly<Record<string, unknown>>[]): Call[] {
  return fleetOf(machines).calls;
}

/** As classes do destaque de uma aba (e da apagada): o resto é o tamanho dela. */
const HIGHLIGHT = 'bg-line text-text text-muted hover:bg-line hover:text-text opacity-50'.split(
  ' ',
);

/**
 * A forma da faixa e do palco, na ordem: o tipo e o nome de cada parte da faixa (o rótulo de um grupo
 * e uma aba pelo título; o + pelo ícone), as classes de tamanho de cada aba e o tipo e as classes de
 * cada filho do palco (a barra lateral e a área das janelas).
 */
function shapeOf(container: HTMLElement) {
  const strip = within(container).getByRole('group', { name: 'Contexts' });
  const stage = Array.from(container.firstElementChild?.children[1]?.children[1]?.children ?? []);
  return {
    strip: Array.from(
      strip.children,
      (part) =>
        `${part.tagName}:${part.querySelector('button')?.getAttribute('title') ?? part.querySelector('[data-icon]')?.getAttribute('data-icon') ?? part.getAttribute('title')}`,
    ),
    tabs: Array.from(strip.querySelectorAll(':scope > div'), (tab) =>
      tab.className
        .split(' ')
        .filter((name) => !HIGHLIGHT.includes(name))
        .join(' '),
    ),
    stage: stage.map((part) => `${part.tagName}:${part.className}`),
  };
}

/** A fazenda sem responder, como o processo principal a diz. */
const FARM_DOWN = { ...FARM, state: 'offline', error: 'ssh: timed out', usage: null } as const;

/** O `ResizeObserver` do navegador, de volta ao fim de cada caso. */
const ORIGINAL = globalThis.ResizeObserver;

afterEach(() => {
  globalThis.ResizeObserver = ORIGINAL;
});

/**
 * Um `ResizeObserver` de mentira: cada um anota o que observa, e a spec diz quando uma área mudou de
 * tamanho (a largura que ela tem e a do que está dentro dela): só quem a observa é avisado.
 */
function watching(): (area: Element, room: number, width: number) => void {
  const watchers: Watcher[] = [];
  class Watcher implements ResizeObserver {
    readonly observed: Element[] = [];
    readonly callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      watchers.push(this);
    }
    observe(target: Element): void {
      this.observed.push(target);
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = Watcher;
  return (area, room, width) => {
    const inner = area.firstElementChild ?? area;
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: room, height: 24 });
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width, height: 24 });
    act(() =>
      watchers
        .filter((watcher) => watcher.observed.includes(area))
        .forEach((watcher) => watcher.callback([], watcher)),
    );
  };
}

/** A área da barra de status que mede os quadros das máquinas. */
function fitOf(view: ReturnType<typeof within>): Element {
  const frame = view.getByRole('button', { name: 'Usage of notebook' });
  return frame.closest('.justify-end') ?? frame;
}

/** O que o quadro de cada máquina mostra na barra de status, na ordem. */
function framesOf(view: ReturnType<typeof within>): (string | null)[] {
  return ['notebook', 'Fazenda'].map(
    (name) => view.getByRole('button', { name: `Usage of ${name}` }).textContent,
  );
}

/** Os quadros das duas máquinas sem os nomes: o passo que cabe numa janela estreita. */
const NAMELESS = [
  'ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
  'ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
];

describe('AppView', () => {
  test('[SHAPPV-BUS-U10] with a project chosen next to the brand, the activity bar gives its windows, with no metrics', async () => {
    const project = '/home/ana/Loja';
    mainAnswering({
      ...answers,
      'projects:list': ok({
        projects: [{ path: project, name: 'Loja', person: 'ana' }],
        invalid: [],
      }),
    });
    const view = within(render(<AppView />).container);
    expect(view.queryByRole('button', { name: 'Tests of Loja' })).toBe(null);
    fireEvent.click(await view.findByTitle('Loja'));
    expect((await view.findByRole('button', { name: 'Tests of Loja' })).tagName).toBe('BUTTON');
    expect(view.getByRole('button', { name: 'Command queue of Loja' }).tagName).toBe('BUTTON');
    expect(view.queryByRole('button', { name: 'Metrics for Loja' })).toBe(null);
  });
  test('[SHAPPV-BUS-U01] opens on the work section, on the welcome that asks to connect an account, in the saved theme and in English', async () => {
    mainAnswering(answers);
    const { container, view } = opened();
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    expect(view.getByRole('button', { name: 'Conversations' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect((await view.findByRole('button', { name: 'Connect an account' })).tagName).toBe(
      'BUTTON',
    );
    const root = container.firstElementChild;
    expect(root?.className).toBe('flex h-screen flex-col');
    expect(root?.children[1]?.className).toBe('flex min-h-0 flex-1 flex-row');
    expect(root?.children[1]?.children[1]?.className).toBe(STAGE);
    expect(root?.children[1]?.children[1]?.children).toHaveLength(2);
    expect(document.documentElement.lang).toBe('en');
  });

  test('[SHAPPV-BUS-U02] switches to the Settings section and back to the Agents section', async () => {
    mainAnswering(answers);
    const { view } = opened();
    const settings = view.getByRole('button', { name: 'Settings' });
    fireEvent.click(settings);
    expect(await view.findByText('Codex')).toBeInstanceOf(HTMLSpanElement);
    expect(settings.getAttribute('aria-pressed')).toBe('true');
    expect(view.getByRole('banner').textContent).toBe('Connections');
    expect(view.getByLabelText('Conversations').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(view.getByLabelText('Conversations'));
    expect(await view.findByText('Welcome to Verbo ADE')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.queryByText('Codex')).toBe(null);
  });

  test('[SHAPPV-BUS-U03] a theme chosen in Appearance is applied to the page and saved', async () => {
    const calls = mainAnswering(answers);
    const { view } = opened();
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    fireEvent.click(view.getByText('Appearance'));
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    fireEvent.click(view.getByText('Dracula'));
    expect(document.documentElement.dataset['theme']).toBe('dracula');
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    expect(view.getByRole('button', { name: 'Dracula' }).getAttribute('aria-pressed')).toBe('true');
    expect(calls.filter((call) => call.channel.startsWith('settings:'))).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:theme', input: { theme: 'dracula' } },
    ]);
  });

  test('[SHAPPV-BUS-U04] a saved font is applied to the page through --font-app', async () => {
    mainAnswering({ ...answers, 'settings:appearance': ok({ font: 'Fira Sans' }) });
    render(<AppView />);
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--font-app')).toBe(
        '"Fira Sans", sans-serif',
      ),
    );
  });

  test('[SHAPPV-BUS-U05] choosing Português turns the whole interface to Portuguese and saves it', async () => {
    const calls = mainAnswering(answers);
    const { view } = opened();
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    fireEvent.click(view.getByText('Appearance'));
    fireEvent.click(view.getByRole('button', { name: 'Language' }));
    fireEvent.click(view.getByText('Português'));
    expect(await view.findByText('Aparência', { selector: 'header span' })).toBeInstanceOf(
      HTMLSpanElement,
    );
    expect(document.documentElement.lang).toBe('pt');
    expect(view.getByLabelText('Conversas').getAttribute('aria-pressed')).toBe('false');
    expect(view.getByRole('button', { name: 'Configurações' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(calls.filter((call) => call.channel === 'settings:language')).toStrictEqual([
      { channel: 'settings:language', input: { language: 'pt' } },
    ]);
  });

  test('[SHAPPV-BUS-U06] the toggle above the sections hides the sidebar and shows it again', async () => {
    mainAnswering(answers);
    const { view } = opened();
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    fireEvent.click(view.getByRole('button', { name: 'Conversations' }));
    expect(await view.findByRole('navigation', { name: 'Conversations' })).toBeInstanceOf(
      HTMLElement,
    );
    fireEvent.click(view.getByRole('button', { name: 'Hide the sidebar' }));
    expect(view.queryByRole('navigation')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Show the sidebar' }));
    expect(view.getByRole('navigation', { name: 'Conversations' })).toBeInstanceOf(HTMLElement);
  });

  test('[SHAPPV-BUS-U07] with a provider connected, new conversation in the sidebar starts a chat of the personal place in its window, with the box to write it; the sidebar lists it only once it is born', async () => {
    mainAnswering({
      ...answers,
      'connections:list': ok({
        connections: [
          { id: 'codex-pessoal', provider: 'codex', label: 'Pessoal', auth: 'subscription' },
        ],
      }),
    });
    const { view } = opened();
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(view.getByRole('button', { name: 'Conversations' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const sidebar = within(await view.findByRole('navigation', { name: 'Conversations' }));
    fireEvent.click(await sidebar.findByRole('button', { name: 'New conversation' }));
    expect(await view.findByText('A chat of its own')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByRole('navigation', { name: 'Conversations' }).textContent).toBe(
      'New conversationSearchNew context',
    );
    expect(view.getByLabelText('Message').tagName).toBe('TEXTAREA');
  });

  test('[SHAPPV-BUS-U08] the sidebar shows only the place chosen next to the brand: the personal one first, then the chosen project, with its agents and only its chats, remembered on this device', async () => {
    const shop = '/home/ana/loja';
    const chat = { title: '', runtime: CHAT_RUNTIME, createdAt: '2026-11-27T09:00:00.000Z' };
    const calls = mainAnswering({
      ...answers,
      'chats:activity': ok({ working: [], asking: [], approving: [], unread: [] }),
      'projects:list': ok({ projects: [{ path: shop, name: 'Loja', person: 'ana' }], invalid: [] }),
      'chats:list': ok({
        chats: [
          { ...chat, id: 'pessoal', title: 'Do dia a dia' },
          { ...chat, id: 'loja', title: 'Da loja', project: shop },
        ],
        invalid: [],
      }),
    });
    const { container, unmount } = render(<AppView />);
    const view = within(container);
    expect(await view.findByText('Do dia a dia')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Da loja')).toBe(null);
    expect(view.getByTitle('Personal').getAttribute('aria-current')).toBe('page');
    fireEvent.click(view.getByTitle('Loja'));
    expect(await view.findByText('Da loja')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Do dia a dia')).toBe(null);
    expect(view.getByTitle('Loja').getAttribute('aria-current')).toBe('page');
    const inputsOf = (channel: string): string[] =>
      calls.filter((call) => call.channel === channel).map((call) => JSON.stringify(call.input));
    const loja = JSON.stringify({ project: shop });
    await waitFor(() =>
      expect(new Set(inputsOf('agents:list').filter((input) => input === loja))).toStrictEqual(
        new Set([loja]),
      ),
    );
    expect(new Set(inputsOf('rooms:list').filter((input) => input === loja))).toStrictEqual(
      new Set([loja]),
    );
    unmount();
    const again = within(render(<AppView />).container);
    expect(await again.findByText('Da loja')).toBeInstanceOf(HTMLElement);
    expect(again.getByTitle('Loja').getAttribute('aria-current')).toBe('page');
  });

  test('[SHAPPV-BUS-U09] the browser button of the activity bar opens its window, which stays after a visit to the Settings', async () => {
    const empty = ok({ tabs: [], active: null, driven: 0 });
    mainAnswering({ ...answers, 'browser:state': empty, 'browser:place': empty });
    const { view } = opened();
    const browser = view.getByRole('button', { name: 'Browser' });
    expect(browser.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    fireEvent.click(browser);
    expect(view.getByRole('button', { name: 'Conversations' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(browser.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    expect(browser.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(view.getByLabelText('Conversations'));
    expect(await view.findByText(/^No tab open/)).toBeInstanceOf(HTMLElement);
    expect(browser.getAttribute('aria-pressed')).toBe('true');
  });
  test('[SHAPPV-BUS-U11] the first time on this device the work section is a sketch with no text until the appearance comes; the next time it starts in it', async () => {
    const appearance = Promise.withResolvers<unknown>();
    mainAnswering({ ...answers, 'settings:appearance': appearance.promise });
    const first = render(<AppView />);
    await act(() => Promise.resolve());
    const stage = first.container.firstElementChild?.children[1]?.children[1];
    expect(stage?.textContent).toBe('');
    expect(stage?.querySelectorAll('[aria-hidden="true"]').length).toBe(2);
    await act(() => appearance.resolve(ok({ theme: 'nord', language: 'pt' })));
    expect((await within(first.container).findByText('Boas-vindas ao Verbo ADE')).tagName).toBe(
      'P',
    );
    first.unmount();
    document.documentElement.lang = 'en';
    document.documentElement.dataset['theme'] = 'verbo-dark';
    const next = render(<AppView />);
    expect(document.documentElement.lang).toBe('pt');
    expect(document.documentElement.dataset['theme']).toBe('nord');
    expect(within(next.container).getByText('Boas-vindas ao Verbo ADE').tagName).toBe('P');
    next.unmount();
  });

  test('[SHAPPV-BUS-U12] switching the tab of the context hides the windows of the other and shows the ones of this one, as they were', async () => {
    withShop([]);
    const { container, view } = opened();
    fireEvent.click(await view.findByRole('button', { name: 'Agents and rooms of Personal' }));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Agents and rooms']));
    fireEvent.click(view.getByTitle('Loja'));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Verbo ADE']));
    expect(view.getByText('Welcome to Verbo ADE').closest('[hidden]')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Tests of Loja' }));
    expect(windowsOf(container)).toStrictEqual(['Tests']);
    fireEvent.click(view.getByTitle('Personal'));
    expect(windowsOf(container)).toStrictEqual(['Agents and rooms']);
    expect(view.queryByRole('button', { name: 'Tests of Loja' })).toBe(null);
  });

  test('[SHAPPV-BUS-U13] a chat of a sandbox (worktree) of the current context opens in it, and only there', async () => {
    withShop([chatOf('rota', 'Rotas novas', '/home/ana/.verbo-ade/sandboxes/login')]);
    localStorage.setItem('verbo-ade.place', SHOP);
    const { container, view } = opened();
    fireEvent.click(await view.findByText('Rotas novas'));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Rotas novasgpt-6.2-sol']));
    fireEvent.click(view.getByTitle('Personal'));
    expect(windowsOf(container)).toStrictEqual(['Verbo ADE']);
    expect(
      view.getAllByText('Rotas novas').every((title) => title.closest('[hidden]') !== null),
    ).toBe(true);
  });

  test('[SHAPPV-BUS-U14] the text and the image not sent in a chat are still there after switching the context and back', async () => {
    withShop([], {
      'connections:list': ok({
        connections: [
          { id: 'codex-pessoal', provider: 'codex', label: 'Pessoal', auth: 'subscription' },
        ],
      }),
    });
    const { view } = opened();
    const sidebar = within(await view.findByRole('navigation', { name: 'Conversations' }));
    fireEvent.click(await sidebar.findByRole('button', { name: 'New conversation' }));
    fireEvent.change(await view.findByLabelText('Message'), { target: { value: 'Ver a loja' } });
    const image = new File(['oi'], 'foto.png', { type: 'image/png' });
    fireEvent.change(view.getByLabelText('Attach images'), { target: { files: [image] } });
    await view.findByRole('button', { name: 'Remove foto.png' });
    fireEvent.click(view.getByTitle('Loja'));
    await waitFor(() => expect(view.getByLabelText('Message').closest('[hidden]')).not.toBe(null));
    fireEvent.click(view.getByTitle('Personal'));
    expect(view.getByLabelText('Message').closest('[hidden]')).toBe(null);
    expect(view.getByDisplayValue('Ver a loja')).toBe(view.getByLabelText('Message'));
    expect(view.getByRole('button', { name: 'Remove foto.png' }).tagName).toBe('BUTTON');
  });

  test('[SHAPPV-BUS-U15] opening the app again shows the windows of each context as they were saved', async () => {
    withShop([]);
    const first = render(<AppView />);
    fireEvent.click(
      await within(first.container).findByRole('button', { name: 'Agents and rooms of Personal' }),
    );
    fireEvent.click(within(first.container).getByTitle('Loja'));
    fireEvent.click(within(first.container).getByRole('button', { name: 'Tests of Loja' }));
    first.unmount();
    const again = render(<AppView />);
    const view = within(again.container);
    await waitFor(() => expect(windowsOf(again.container)).toStrictEqual(['Tests']));
    fireEvent.click(view.getByTitle('Personal'));
    expect(windowsOf(again.container)).toStrictEqual(['Agents and rooms']);
  });

  test('[SHAPPV-BUS-U16] each other context shows the most urgent state of its chats on its tab, as the main process says (an approval, then a question, then unread; working marks nothing), and the sign goes as soon as the chat is seen, with nothing stale', async () => {
    const main = fleetOf([HERE], [marked('local', SHOP, 'approval')]);
    const { view } = opened();
    expect(
      (await view.findByRole('img', { name: 'Waiting for your approval' })).closest('button'),
    ).toBe(view.getByTitle('Loja'));
    expect(view.getByTitle('Personal').querySelector('svg[role="img"]')).toBe(null);
    expect(view.queryByRole('img', { name: 'Finished, unread' })).toBe(null);
    main.marks.splice(0);
    act(() => main.bus.emit(remotesEvents.marked.channel, {}));
    await waitFor(() => expect(view.getByTitle('Loja').textContent).toBe('Loja'));
  });

  test('[SHAPPV-BUS-U17] pressing a tab of another machine keeps the strip, with the same parts in the same order, takes the work off the screen, tells the main process, and only then mounts it again from that machine, on that context: nothing of one leaks to the other', async () => {
    const { calls, marks } = fleetOf([HERE, FARM], [marked('fazenda', '/srv/api', 'approval')]);
    const { container, view } = opened();
    await view.findByText('Chat daqui');
    const tab = await view.findByTitle('API');
    await waitFor(() => expect(tab.textContent).toBe('APIWaiting for your approval'));
    expect(
      view.getAllByTitle('Personal').map((one) => one.getAttribute('aria-current')),
    ).toStrictEqual(['page', null]);
    const shape = shapeOf(container);
    const before = calls.length;
    fireEvent.click(tab);
    expect(shapeOf(container)).toStrictEqual(shape);
    expect(view.queryByText('Chat daqui')).toBe(null);
    await view.findByText('Chat de lá');
    await waitFor(() => expect(view.getByTitle('API').getAttribute('aria-current')).toBe('page'));
    expect(view.queryByText('Chat daqui')).toBe(null);
    const after = calls.slice(before).map((call) => call.channel);
    expect(calls.slice(before).find((call) => call.channel === 'remotes:focus')).toStrictEqual({
      channel: 'remotes:focus',
      input: { machine: 'fazenda' },
    });
    expect(after.indexOf('remotes:focus') < after.indexOf('projects:list')).toBe(true);
    expect(after.indexOf('remotes:focus') < after.indexOf('chats:list')).toBe(true);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
    expect(localStorage.getItem('verbo-ade.place:fazenda')).toBe('/srv/api');
    expect(localStorage.getItem('verbo-ade.place')).toBe('');
    expect((await view.findByTitle('Loja')).getAttribute('aria-current')).toBe(null);
    marks.splice(0);
    fireEvent.click(view.getByTitle('Loja'));
    await waitFor(() => expect(view.getByTitle('Loja').getAttribute('aria-current')).toBe('page'));
    await waitFor(() => expect(view.getByTitle('API').textContent).toBe('API'));
    expect(view.queryByText('Chat de lá')).toBe(null);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
    expect(localStorage.getItem('verbo-ade.place')).toBe(SHOP);
    expect(localStorage.getItem('verbo-ade.place:fazenda')).toBe('/srv/api');
  });

  test('[SHAPPV-BUS-U18] the + of a remote machine goes to it and asks the folder of the project in the picker of the app, which browses the folders there, never in the system dialog', async () => {
    const calls = fleetAnswering([HERE, FARM]);
    const { container, view } = opened();
    fireEvent.click(await view.findByRole('button', { name: 'New context on Fazenda' }));
    fireEvent.click(await view.findByRole('button', { name: 'api' }));
    await view.findByDisplayValue('/home/ana/api');
    expect(windowsOf(container).at(-1)).toBe('New context');
    fireEvent.click(view.getByText('Open this folder'));
    await waitFor(() => expect(windowsOf(container).includes('New context')).toBe(false));
    expect(calls.filter((call) => call.channel === 'projects:add')).toStrictEqual([
      { channel: 'projects:add', input: { path: '/home/ana/api' } },
    ]);
    expect(calls.filter((call) => call.channel === 'window:folder')).toStrictEqual([]);
    expect(
      calls.filter((call) => call.channel === 'projects:browse').map((call) => call.input),
    ).toStrictEqual([{ path: null }, { path: '/home/ana/api' }]);
  });

  test('[SHAPPV-BUS-U19] pressing a tab of a machine with no connection leads to the machines in Settings, where what is missing shows, without changing the focus', async () => {
    const calls = fleetAnswering([
      HERE,
      { ...FARM, state: 'unauthorized', error: 'Permission denied (publickey).', usage: null },
    ]);
    const { container, view } = opened();
    await view.findByText('Chat daqui');
    fireEvent.click((await view.findAllByTitle('Personal'))[1] ?? container);
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Machines']));
    expect(view.getByText('Permission denied (publickey).').tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Reconnect' }).tagName).toBe('BUTTON');
    expect(
      calls.filter((call) => call.channel === 'remotes:focus').map((call) => call.input),
    ).toStrictEqual([{ machine: 'local' }]);
    expect(
      view.getAllByTitle('Personal').map((one) => one.getAttribute('aria-current')),
    ).toStrictEqual(['page', null]);
  });

  test('[SHAPPV-BUS-U20] with remote machines the status bar shows the usage of every machine, always, from one reading for all; with only this one, the app is as it has always been', async () => {
    const calls = fleetAnswering([HERE, FARM]);
    const fleet = render(<AppView />);
    expect(
      (await within(fleet.container).findByRole('button', { name: 'Usage of Fazenda' }))
        .textContent,
    ).toBe('ConnectedFazendaCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB');
    expect(
      within(fleet.container).getByRole('button', { name: 'Usage of notebook' }).textContent,
    ).toBe('ConnectednotebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB');
    expect(calls.filter((call) => call.channel === 'machine:usage')).toStrictEqual([]);
    fleet.unmount();
    fleetAnswering([HERE]);
    const alone = render(<AppView />);
    const view = within(alone.container);
    expect((await view.findByRole('button', { name: 'Machine usage' })).textContent).toBe(
      'CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
    );
    await view.findByTitle('Loja');
    expect(
      Array.from(view.getByRole('group', { name: 'Contexts' }).children, (part) => part.tagName),
    ).toStrictEqual(['DIV', 'DIV', 'BUTTON']);
  });

  test('[SHAPPV-BUS-U21] with the machine in focus out of reach, a notice takes the place of its windows, saying which machine, the state and what ssh said; nothing of it is read meanwhile, reconnecting asks the main process, and when it is back its work mounts again', async () => {
    const main = fleetOf([HERE, FARM]);
    const { container, view } = opened();
    fireEvent.click(await view.findByTitle('API'));
    await view.findByText('Chat de lá');
    const before = main.calls.length;
    main.place([HERE, FARM_DOWN]);
    expect((await view.findByText('No connection to Fazenda')).tagName).toBe('P');
    expect(view.queryByText('Chat de lá')).toBe(null);
    expect(windowsOf(container)).toStrictEqual(['Fazenda']);
    expect(view.getByText('No answer', { selector: 'span' }).tagName).toBe('SPAN');
    expect(view.getByText('ssh: timed out').className).toBe('text-xs text-faint font-mono');
    expect(view.getByRole('button', { name: 'Usage of Fazenda' }).textContent).toBe(
      'No answerFazenda',
    );
    fireEvent.click(view.getByText('Reconnect'));
    await waitFor(() =>
      expect(main.calls.filter((call) => call.channel === 'remotes:reconnect')).toStrictEqual([
        { channel: 'remotes:reconnect', input: { machine: 'fazenda' } },
      ]),
    );
    const read = main.calls.slice(before).map((call) => call.channel);
    expect(read.includes('projects:list')).toBe(false);
    expect(read.includes('chats:list')).toBe(false);
    main.place([HERE, FARM]);
    await view.findByText('Chat de lá');
    expect(view.queryByText('No connection to Fazenda')).toBe(null);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
  });

  test('[SHAPPV-BUS-U22] from the notice, going back lands on this machine, and the shortcut lands on it with the machines open in Settings, where the one out of reach shows what to do', async () => {
    const main = fleetOf([HERE, FARM]);
    const { container, view } = opened();
    fireEvent.click(await view.findByTitle('API'));
    await view.findByText('Chat de lá');
    main.place([HERE, FARM_DOWN]);
    fireEvent.click(await view.findByText('Back to this machine'));
    await view.findByText('Chat daqui');
    expect(view.queryByText('No connection to Fazenda')).toBe(null);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
    main.place([HERE, FARM]);
    fireEvent.click(await view.findByTitle('API'));
    await view.findByText('Chat de lá');
    main.place([HERE, FARM_DOWN]);
    fireEvent.click(await view.findByText('Open Settings → Machines'));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Machines']));
    expect(
      (
        await view.findByText(
          'The machine did not answer. It is tried again on its own; check the network and the address.',
        )
      ).tagName,
    ).toBe('P');
    expect(view.getByRole('button', { name: 'Settings' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
    expect(
      main.calls.filter((call) => call.channel === 'remotes:focus').map((call) => call.input),
    ).toStrictEqual([
      { machine: 'local' },
      { machine: 'fazenda' },
      { machine: 'local' },
      { machine: 'fazenda' },
      { machine: 'local' },
    ]);
  });

  test('[SHAPPV-BUS-U23] opening with the remembered remote out of reach, the app stays on this machine with no notice and does not forget it; once the person chose something here, the remote connecting does not pull them out', async () => {
    const main = fleetOf([HERE, FARM_DOWN]);
    localStorage.setItem('verbo-ade.machine', 'fazenda');
    const { view } = opened();
    await view.findByText('Chat daqui');
    expect(view.queryByText('No connection to Fazenda')).toBe(null);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('fazenda');
    expect(
      view.getAllByTitle('Personal').map((tab) => tab.getAttribute('aria-current')),
    ).toStrictEqual(['page', null]);
    fireEvent.pointerDown(view.getByText('Chat daqui'));
    main.place([HERE, FARM]);
    await view.findByTitle('API');
    await act(() => Promise.resolve());
    expect(view.getByText('Chat daqui').tagName).toBe('SPAN');
    expect(
      main.calls.filter((call) => call.channel === 'remotes:focus').map((call) => call.input),
    ).toStrictEqual([{ machine: 'local' }]);
    expect(localStorage.getItem('verbo-ade.machine')).toBe('local');
  });

  test('[SHAPPV-BUS-U24] switching to a slow machine, the strip and the stage keep their parts in the same order, and the tabs and the areas the same size classes: before, while asked, while its data are held and once they come', async () => {
    const main = fleetOf([HERE, FARM]);
    const { container, view } = opened();
    await view.findByText('Chat daqui');
    await view.findByTitle('API');
    const shape = shapeOf(container);
    expect(shape.strip.length).toBe(8);
    expect(shape.stage).toStrictEqual([
      'NAV:flex shrink-0 overflow-hidden transition-all duration-200 ease-out mr-2 w-80 opacity-100',
      'DIV:flex min-h-0 min-w-0 basis-0 grow-48 flex-row',
    ]);
    const focus = Promise.withResolvers<void>();
    const world = Promise.withResolvers<void>();
    main.held.focus = focus.promise;
    main.held.world = world.promise;
    fireEvent.click(view.getByTitle('API'));
    expect(shapeOf(container)).toStrictEqual(shape);
    expect(view.getByTitle('API').getAttribute('aria-current')).toBe('page');
    expect(container.firstElementChild?.children[1]?.children[1]?.textContent).toBe('');
    await act(() => focus.resolve());
    const sidebar = await view.findByRole('navigation', { name: 'Conversations' });
    expect(shapeOf(container)).toStrictEqual(shape);
    expect(sidebar.querySelectorAll('[aria-hidden="true"]').length).toBe(1);
    expect(view.queryByText('Chat daqui')).toBe(null);
    expect(view.queryByText('Chat de lá')).toBe(null);
    await act(() => world.resolve());
    await view.findByText('Chat de lá');
    expect(shapeOf(container)).toStrictEqual(shape);
    expect(view.getByTitle('API').getAttribute('aria-current')).toBe('page');
  });

  test('[SHAPPV-BUS-U25] the sign of a context of a machine out of focus reaches its tab, and the most urgent of the machine the name of its group, with the sign of the chats, as for the machine in focus', async () => {
    fleetOf([HERE, FARM], [marked('fazenda', '/srv/api', 'approval')]);
    const view = within(render(<AppView />).container);
    await waitFor(() =>
      expect(view.getByTitle('API').textContent).toBe('APIWaiting for your approval'),
    );
    expect(view.getByTitle('Fazenda').textContent).toBe(
      'ConnectedWaiting for your approvalFazenda',
    );
  });

  test('[SHAPPV-BUS-U26] with the machine in focus held by the sync of its version, a notice with the state of the sync takes the place of its windows; up to date, its work mounts again', async () => {
    const main = fleetOf([HERE, FARM]);
    const { view } = opened();
    fireEvent.click(await view.findByTitle('API'));
    await view.findByText('Chat de lá');
    const sync = { version: '0.1.0', received: null, total: null, reason: null };
    main.place([HERE, { ...FARM, sync: { ...sync, state: 'downloading' } }]);
    expect((await view.findByText('Fazenda is not on the version of this app')).tagName).toBe('P');
    expect(view.queryByText('Chat de lá')).toBe(null);
    main.place([HERE, { ...FARM, sync: { ...sync, state: 'current' } }]);
    await view.findByText('Chat de lá');
    expect(view.queryByText('Fazenda is not on the version of this app')).toBe(null);
  });

  test('[SHAPPV-BUS-U27] in a narrow window, switching to a slow machine keeps the frames of the machines without the names: while asked, while its data are held and once they come, with no new measure going back', async () => {
    const main = fleetOf([HERE, FARM]);
    const fire = watching();
    const { view } = opened();
    await view.findByText('Chat daqui');
    await view.findByTitle('API');
    fire(fitOf(view), 650, 700);
    fire(fitOf(view), 650, 600);
    const shrunk = framesOf(view);
    const focus = Promise.withResolvers<void>();
    const world = Promise.withResolvers<void>();
    main.held.focus = focus.promise;
    main.held.world = world.promise;
    fireEvent.click(view.getByTitle('API'));
    const asked = framesOf(view);
    fire(fitOf(view), 650, 600);
    const remeasured = framesOf(view);
    await act(() => focus.resolve());
    await view.findByRole('navigation', { name: 'Conversations' });
    const held = framesOf(view);
    await act(() => world.resolve());
    await view.findByText('Chat de lá');
    expect(shrunk).toStrictEqual(NAMELESS);
    expect([asked, remeasured, held, framesOf(view)]).toStrictEqual([
      NAMELESS,
      NAMELESS,
      NAMELESS,
      NAMELESS,
    ]);
  });

  test('[SHAPPV-BUS-U28] while a remote downloads the version of this app, each new reading of the machines keeps the frames without the names', async () => {
    const main = fleetOf([HERE, FARM]);
    const fire = watching();
    const { view } = opened();
    fireEvent.click(await view.findByTitle('API'));
    await view.findByText('Chat de lá');
    fire(fitOf(view), 650, 700);
    fire(fitOf(view), 650, 600);
    const shrunk = framesOf(view);
    const sync = { state: 'downloading', version: '0.1.0', total: 1000, reason: null } as const;
    main.place([HERE, { ...FARM, sync: { ...sync, received: 100 } }]);
    await view.findByText('Downloading version 0.1.0: 10%');
    const started = framesOf(view);
    main.place([HERE, { ...FARM, sync: { ...sync, received: 400 } }]);
    await view.findByText('Downloading version 0.1.0: 40%');
    expect(shrunk).toStrictEqual(NAMELESS);
    expect([started, framesOf(view)]).toStrictEqual([NAMELESS, NAMELESS]);
  });
});
