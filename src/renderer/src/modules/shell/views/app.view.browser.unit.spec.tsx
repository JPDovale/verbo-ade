import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { remotesContract, remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { AppView } from './app.view';

/**
 * As caixas da janela num navegador de verdade (o projeto `browser`: Chromium headless, viewport de
 * 1280×800, com os tokens e o Tailwind do app): a troca de máquina só muda o que há dentro das áreas.
 * Cada caixa é comparada com a da mesma área em outra fase da mesma execução, nunca com números
 * escritos aqui (que dependem da fonte).
 */

/** O que a moldura relê sozinha: o navegador embutido, sem abas, e a atualização do app, sem nada novo. */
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
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

/** O que qualquer máquina responde: nenhuma conta, nenhum agente, nada rodando. */
const ANSWERS: Record<string, unknown> = {
  'window:state': ok({ maximized: false }),
  'settings:appearance': ok({ theme: 'nord' }),
  'settings:language': ok({ theme: 'nord', language: 'en' }),
  'code-host:describe': ok({ id: 'github', label: 'GitHub', mcp: null }),
  'code-host:list': ok({ accounts: [] }),
  'connections:list': ok({ connections: [] }),
  'agents:list': ok({ agents: [], invalid: [], revisions: {} }),
  'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
  'settings:composer': ok({}),
  'connections:usage': ok({ accounts: [] }),
  'machine:usage': fail({ code: 'io-failed', message: 'sem /proc' }),
  'chats:activity': ok({ working: [], asking: [], approving: [], unread: [] }),
  'sandboxes:list': ok({ sandboxes: [] }),
  'sandboxes:recipe': ok({ text: 'version: 1\n', suggested: '' }),
  'tests:list': ok({ parallel: 0, suites: [], runs: [], total: 0 }),
  'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
  'projects:folders': ok({ folders: [], primary: null }),
  'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
};

const RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  effort: null,
  account: null,
  sandbox: 'workspace-write',
};

/** Um chat da pasta dada (a Pessoal, sem ela). */
function chatOf(id: string, title: string, project?: string) {
  return { id, title, runtime: RUNTIME, createdAt: '2026-11-27T09:00:00.000Z', project };
}

const GB = 1024 ** 3;
const SERVER = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };
const USAGE = { cpu: 40, cores: 4, memory: { used: 2 * GB, total: 8 * GB } };
const HERE = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: SERVER,
  usage: USAGE,
};
const FARM = { ...HERE, id: 'fazenda', name: 'Fazenda', local: false, address: 'ana@fazenda' };
const MACHINES = [HERE, FARM];

/** O que cada máquina responde: a local tem a loja e um chat; a fazenda, a API e outro chat. */
const WORLDS: Record<string, Record<string, unknown>> = {
  local: {
    'projects:list': ok({
      projects: [{ path: '/home/ana/loja', name: 'Loja', person: 'ana' }],
      invalid: [],
    }),
    'chats:list': ok({
      chats: [chatOf('um', 'Chat daqui'), chatOf('tres', 'Chat da loja', '/home/ana/loja')],
      invalid: [],
    }),
  },
  fazenda: {
    'projects:list': ok({
      projects: [{ path: '/srv/api', name: 'API', person: 'ana' }],
      invalid: [],
    }),
    'chats:list': ok({ chats: [chatOf('dois', 'Chat de lá', '/srv/api')], invalid: [] }),
  },
};

/** O que a remota lenta segura: a confirmação do foco e o mundo da máquina que entra (soltos pela spec). */
interface Held {
  focus: PromiseWithResolvers<void>;
  world: PromiseWithResolvers<void>;
}

/** Nada segurado: tudo responde logo. */
function open(): Held {
  const focus = Promise.withResolvers<void>();
  const world = Promise.withResolvers<void>();
  focus.resolve();
  world.resolve();
  return { focus, world };
}

/** A ponte das máquinas: o que está segurado, as máquinas que o processo principal diz e o seu canal. */
interface Fleet {
  held: Held;
  machines: readonly Readonly<Record<string, unknown>>[];
  readonly bus: Bus;
}

/**
 * A ponte com a local e a fazenda (as de `machines`, trocáveis, que `remotes:changed` no `bus` manda
 * reler): o processo principal diz as máquinas e guarda o foco; as listagens de cada máquina vêm sem
 * trocar o foco; as outras chamadas respondem o mundo da em foco. A latência é a do que está em `held`:
 * `remotes:focus` espera `held.focus`, e o mundo da máquina (os projetos, os chats e o resto),
 * `held.world`. Trocar `held` por um novo segura a próxima troca. O que vem em `answers` troca, em
 * qualquer máquina, a resposta de sempre (as contas lidas, por exemplo).
 */
function slowFleet(answers: Record<string, unknown> = {}): Fleet {
  cleanup();
  localStorage.clear();
  document.documentElement.lang = 'en';
  const bus = new Bus();
  const main = { focused: 'local' };
  const state: Fleet = { held: open(), machines: MACHINES, bus };
  const own: Record<string, (input: unknown) => Promise<unknown>> = {
    'remotes:overview': () =>
      Promise.resolve(
        ok({
          machines: state.machines.map((one) => ({ ...one, focused: one['id'] === main.focused })),
        }),
      ),
    'remotes:focus': (input) =>
      state.held.focus.promise.then(() => {
        main.focused = remotesContract.focus.input.parse(input).machine;
        bus.emit(hostEvents.restored.channel, {});
        return ok({ machine: main.focused });
      }),
    'remotes:projects': (input) =>
      Promise.resolve(
        WORLDS[remotesContract.projects.input.parse(input).machine]?.['projects:list'],
      ),
  };
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) =>
      own[channel]?.(input) ??
      state.held.world.promise.then(
        () => ({ ...QUIET, ...ANSWERS, ...answers, ...WORLDS[main.focused] })[channel],
      ),
    bus.subscribe,
  );
  return state;
}

/** Segura a próxima troca: o foco e o mundo da máquina que entra só respondem quando a spec soltar. */
function hold(state: { held: Held }): Held {
  state.held = { focus: Promise.withResolvers<void>(), world: Promise.withResolvers<void>() };
  return state.held;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A caixa de um elemento na janela. */
function boxOf(element: Element | null | undefined): Box | undefined {
  const rect = element?.getBoundingClientRect();
  return rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/** As áreas da janela: a barra de título, a faixa, a barra de atividades, o palco e a barra de status. */
function areasOf(container: HTMLElement) {
  const root = container.firstElementChild;
  const workspace = root?.children[1];
  return {
    title: root?.children[0],
    strip: within(container).getByRole('group', { name: 'Contexts' }),
    activity: workspace?.children[0],
    stage: workspace?.children[1],
    status: root?.children[2],
  };
}

/**
 * A forma da faixa e do palco, na ordem: o tipo e o nome de cada parte da faixa (o rótulo de um grupo
 * e uma aba pelo título; o + pelo ícone) e o tipo de cada filho do palco (a barra lateral e a área das
 * janelas).
 */
function shapeOf(container: HTMLElement) {
  const { strip, stage } = areasOf(container);
  return {
    strip: Array.from(
      strip.children,
      (part) =>
        `${part.tagName}:${part.querySelector('button')?.getAttribute('title') ?? part.querySelector('[data-icon]')?.getAttribute('data-icon') ?? part.getAttribute('title')}`,
    ),
    stage: Array.from(stage?.children ?? [], (part) => part.tagName),
  };
}

/** Espera as fontes e um quadro da tela: o que se mede é o que a pessoa vê. */
async function painted(): Promise<void> {
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
}

/** As caixas de cada área, e as de cada parte da faixa e de cada filho do palco, na ordem. */
async function boxesOf(container: HTMLElement) {
  await painted();
  const { title, strip, activity, stage, status } = areasOf(container);
  return {
    title: boxOf(title),
    strip: boxOf(strip),
    parts: Array.from(strip.children, boxOf),
    activity: boxOf(activity),
    stage: boxOf(stage),
    children: Array.from(stage?.children ?? [], boxOf),
    status: boxOf(status),
  };
}

/** O texto das áreas onde mora o trabalho de uma máquina: a barra lateral e as janelas. */
function stageText(container: HTMLElement): string | null | undefined {
  return areasOf(container).stage?.textContent;
}

/** Abre o app na local (com as respostas dadas), com tudo dela já na tela e as abas da fazenda na faixa. */
async function opened(answers: Record<string, unknown> = {}) {
  const state = slowFleet(answers);
  const { container } = render(<AppView />);
  const view = within(container);
  await view.findByText('Chat daqui');
  await view.findByTitle('API');
  return { state, container, view };
}

/**
 * Uma janela estreita: os quadros das máquinas não cabem com os nomes (precisam de uns 540px), e cabem
 * sem eles com folga.
 */
const NARROW = 480;

/**
 * Uma janela estreita com uma conta à esquerda (uns 80px dela e do respiro): os quadros das máquinas
 * não cabem com os nomes, e cabem sem eles ao lado da conta (em `NARROW`, nem sem eles).
 */
const NARROW_BESIDE = 560;

/** Os quadros das duas máquinas sem os nomes. */
const NAMELESS = [
  'ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
  'ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
];

/** O que o quadro de cada máquina mostra na barra de status, na ordem. */
function framesOf(view: ReturnType<typeof within>): (string | null)[] {
  return ['notebook', 'Fazenda'].map(
    (name) => view.getByRole('button', { name: `Usage of ${name}` }).textContent,
  );
}

/** As máquinas passam a ser a local e a fazenda baixando a versão nova, com o tanto que já chegou. */
function downloading(state: Fleet, received: number): void {
  const sync = { state: 'downloading', version: '0.1.0', received, total: 1000, reason: null };
  state.machines = [HERE, { ...FARM, sync }];
  act(() => state.bus.emit(remotesEvents.changed.channel, {}));
}

/** Uma conta lida, com as duas janelas: a marca e as barras dela vão no canto esquerdo da barra de status. */
const PLAN: Record<string, unknown> = {
  'connections:usage': ok({
    accounts: [
      {
        connection: 'codex-assinatura',
        provider: 'codex',
        label: 'Assinatura',
        status: 'ok',
        plan: 'plus',
        windows: [
          { kind: 'session', used: 5 },
          { kind: 'weekly', used: 40 },
        ],
      },
    ],
  }),
};

/** Uma caixa inteira dentro da janela: nada dela passa da borda esquerda, da direita nem da de cima. */
const INSIDE = { left: true, right: true, top: true };

/** De que bordas da janela a caixa não passa (sem caixa, de nenhuma). */
function insideOf(box: Box | undefined) {
  return {
    left: (box?.x ?? -1) >= 0,
    right: (box?.x ?? 0) + (box?.width ?? Infinity) <= window.innerWidth,
    top: (box?.y ?? -1) >= 0,
  };
}

/**
 * Passa o mouse sobre o botão de uma conta e, com a tela pintada, mede a caixa dele e de que bordas
 * da janela o painel que abriu não passa; depois tira o mouse.
 */
async function hovered(account: HTMLElement) {
  fireEvent.pointerEnter(account);
  await painted();
  const panel = insideOf(boxOf(account.nextElementSibling?.firstElementChild));
  fireEvent.pointerLeave(account);
  return { account: boxOf(account), panel };
}

/** A local sozinha, com o disco e os limites lidos: o quadro mais largo que ela mostra. */
const LOADED = {
  ...HERE,
  usage: { ...USAGE, disk: [{ kind: 'private', used: 50 * GB, free: 50 * GB, total: 100 * GB }] },
  jobs: {
    tests: { limit: 2, occupancy: { running: 2, queued: 3 } },
    sandboxes: { limit: null, occupancy: { running: 1, queued: 0 } },
    commands: { limit: 4, occupancy: { running: 0, queued: 0 } },
  },
};

/** Contas do Claude Code, cada uma com três janelas, pelo nome. */
const ACCOUNTS = ['um', 'dois', 'tres', 'quatro', 'cinco'].map((name) => ({
  connection: `conta-${name}`,
  provider: 'claude-code',
  label: name,
  status: 'ok',
  plan: 'max',
  windows: [
    { kind: 'session', used: 5 },
    { kind: 'weekly', used: 40 },
    { kind: 'opus', used: 10 },
  ],
}));

/** Os quadros ao lado das contas: depois delas e do respiro da barra, sem tomar o ponteiro delas. */
const BESIDE = { apart: true, pointer: true, panel: INSIDE };

/** Uma caixa vazia, no canto da janela: a de um elemento que não está lá. */
const NOWHERE: Box = { x: 0, y: 0, width: 0, height: 0 };

/** Se a caixa da direita começa depois da da esquerda e do respiro da barra (8px). */
function apartOf(left: Box | undefined, right: Box | undefined): boolean {
  const one = left ?? NOWHERE;
  const other = right ?? NOWHERE;
  return other.x >= one.x + one.width + 8;
}

/** O que recebe o ponteiro na borda direita de uma caixa, à meia altura dela. */
function atRightEdge(box: Box | undefined): Element | null {
  const { x, y, width, height } = box ?? NOWHERE;
  return document.elementFromPoint(x + width - 2, y + height / 2);
}

/**
 * Abre o app com as primeiras contas lidas (até a do nome dado, a última, que ele espera aparecer) e
 * passa a ter só a local, com o disco e os limites.
 */
async function loaded(count: number, last: string) {
  const answers = { 'connections:usage': ok({ accounts: ACCOUNTS.slice(0, count) }) };
  const { state, container, view } = await opened(answers);
  state.machines = [LOADED];
  act(() => state.bus.emit(remotesEvents.changed.channel, {}));
  const account = await view.findByRole('button', { name: `Usage of ${last}` });
  return { container, view, account };
}

/** Espera o quadro da local chegar ao passo sem o disco, com a tela pintada. */
async function diskless(view: ReturnType<typeof within>): Promise<void> {
  await waitFor(() =>
    expect(view.getByRole('button', { name: 'Machine usage' }).textContent?.includes('Disk')).toBe(
      false,
    ),
  );
  await painted();
}

/**
 * Abre o app numa janela da largura dada, com as primeiras contas lidas (até a do nome dado, a
 * última) e só a local, com o disco e os limites; espera o quadro dela chegar ao passo sem o disco e
 * diz: se o conteúdo dele começa depois das contas e do respiro da barra (8px), se a borda direita da
 * última conta recebe o ponteiro dela e de que bordas da janela o painel dela não passa.
 */
async function besideAccounts(width: number, count: number, last: string) {
  await page.viewport(width, 800);
  const { container, view, account } = await loaded(count, last);
  await diskless(view);
  const { status } = areasOf(container);
  const apart = apartOf(boxOf(status?.children[0]), boxOf(status?.children[2]?.firstElementChild));
  const pointer = account.contains(atRightEdge(boxOf(account)));
  const { panel } = await hovered(account);
  return { apart, pointer, panel };
}

/** Uma troca com a máquina de destino lenta, medindo cada fase: pedida, confirmada sem os dados, com eles. */
async function measuredSwitch(
  container: HTMLElement,
  state: { held: Held },
  tab: string,
  arrived: string,
) {
  const view = within(container);
  const held = hold(state);
  fireEvent.click(view.getByTitle(tab));
  const asked = { shape: shapeOf(container), boxes: await boxesOf(container) };
  held.focus.resolve();
  await view.findByRole('button', { name: 'Settings' });
  const waiting = { shape: shapeOf(container), boxes: await boxesOf(container) };
  held.world.resolve();
  await view.findByText(arrived);
  const done = { shape: shapeOf(container), boxes: await boxesOf(container) };
  return { asked, waiting, done };
}

describe('AppView in a real browser', () => {
  test('[SHAPPV-BRW-U01] from this machine to a slow remote one, the strip, the bars, the sidebar and the windows keep their boxes before, while asked, while its data are held and once they come', async () => {
    const { state, container } = await opened();
    const shape = shapeOf(container);
    const boxes = await boxesOf(container);
    expect(shape).toStrictEqual({
      strip: [
        'SPAN:notebook',
        'DIV:Personal',
        'DIV:Loja',
        'BUTTON:add',
        'SPAN:Fazenda',
        'DIV:Personal',
        'DIV:API',
        'BUTTON:add',
      ],
      stage: ['NAV', 'DIV'],
    });
    const { asked, waiting, done } = await measuredSwitch(container, state, 'API', 'Chat de lá');
    expect(asked.shape).toStrictEqual(shape);
    expect(asked.boxes).toStrictEqual(boxes);
    expect(waiting.shape).toStrictEqual(shape);
    expect(waiting.boxes).toStrictEqual(boxes);
    expect(done.shape).toStrictEqual(shape);
    expect(done.boxes).toStrictEqual(boxes);
  });

  test('[SHAPPV-BRW-U02] from a remote machine back to a slow local one, every box is the same in the four phases', async () => {
    const { state, container, view } = await opened();
    fireEvent.click(view.getByTitle('API'));
    await view.findByText('Chat de lá');
    const shape = shapeOf(container);
    const boxes = await boxesOf(container);
    const { asked, waiting, done } = await measuredSwitch(container, state, 'Loja', 'Chat da loja');
    expect(asked.shape).toStrictEqual(shape);
    expect(asked.boxes).toStrictEqual(boxes);
    expect(waiting.shape).toStrictEqual(shape);
    expect(waiting.boxes).toStrictEqual(boxes);
    expect(done.shape).toStrictEqual(shape);
    expect(done.boxes).toStrictEqual(boxes);
  });

  test('[SHAPPV-BRW-U03] three round trips between the machines add no shift: every box is the one of the first measure', async () => {
    const { state, container } = await opened();
    const boxes = await boxesOf(container);
    const first = await measuredSwitch(container, state, 'API', 'Chat de lá');
    const second = await measuredSwitch(container, state, 'Loja', 'Chat da loja');
    const third = await measuredSwitch(container, state, 'API', 'Chat de lá');
    const fourth = await measuredSwitch(container, state, 'Loja', 'Chat da loja');
    const fifth = await measuredSwitch(container, state, 'API', 'Chat de lá');
    const sixth = await measuredSwitch(container, state, 'Loja', 'Chat da loja');
    expect(first.done.boxes).toStrictEqual(boxes);
    expect(second.done.boxes).toStrictEqual(boxes);
    expect(third.done.boxes).toStrictEqual(boxes);
    expect(fourth.done.boxes).toStrictEqual(boxes);
    expect(fifth.done.boxes).toStrictEqual(boxes);
    expect(sixth.done.boxes).toStrictEqual(boxes);
    expect(sixth.waiting.boxes).toStrictEqual(boxes);
    expect(sixth.asked.boxes).toStrictEqual(boxes);
  });

  test('[SHAPPV-BRW-U04] while the remote is slow, the sidebar and the windows show a sketch with no text of either machine, and the status bar a sketch in the place of the limits and of the accounts, in the same boxes', async () => {
    const { state, container, view } = await opened();
    const boxes = await boxesOf(container);
    const held = hold(state);
    fireEvent.click(view.getByTitle('API'));
    const { stage, status } = areasOf(container);
    expect(stageText(container)).toBe('');
    expect(stage?.querySelectorAll('nav [aria-hidden="true"]').length).toBe(2);
    expect(
      Array.from(
        status?.children ?? [],
        (part) => `${part.tagName}:${part.getAttribute('aria-hidden')}:${part.textContent}`,
      ),
    ).toStrictEqual([
      'SPAN:true:',
      'DIV:true:',
      'SPAN:true:',
      'DIV:null:ConnectednotebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GBConnectedFazendaCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
    ]);
    expect(await boxesOf(container)).toStrictEqual(boxes);
    held.focus.resolve();
    await view.findByRole('button', { name: 'Settings' });
    const sidebar = view.getByRole('navigation', { name: 'Conversations' });
    expect(sidebar.querySelectorAll('[aria-hidden="true"]').length).toBe(1);
    expect(within(sidebar).queryByText('Chat daqui')).toBe(null);
    expect(within(sidebar).queryByText('Chat de lá')).toBe(null);
    expect(stageText(container)?.includes('Chat daqui')).toBe(false);
    expect(stageText(container)?.includes('Chat de lá')).toBe(false);
    expect(await boxesOf(container)).toStrictEqual(boxes);
    held.world.resolve();
    expect((await within(sidebar).findByText('Chat de lá')).tagName).toBe('SPAN');
  });

  test('[SHAPPV-BRW-U05] a tab of the remote has the same width out of focus and in focus: only the highlight moves', async () => {
    const { state, container, view } = await opened();
    const before = boxOf(view.getByTitle('API').parentElement);
    expect(view.getByTitle('API').getAttribute('aria-current')).toBe(null);
    const { asked, done } = await measuredSwitch(container, state, 'API', 'Chat de lá');
    expect(view.getByTitle('API').getAttribute('aria-current')).toBe('page');
    expect(boxOf(view.getByTitle('API').parentElement)).toStrictEqual(before);
    expect(asked.boxes.parts).toStrictEqual(done.boxes.parts);
    expect(
      view.getAllByTitle('Personal').map((tab) => tab.getAttribute('aria-current')),
    ).toStrictEqual([null, null]);
  });

  test('[SHAPPV-BRW-U06] right after the data come no animation runs in the measured areas; a window the person opens afterwards still enters', async () => {
    const { state, container, view } = await opened();
    await measuredSwitch(container, state, 'API', 'Chat de lá');
    expect(container.getAnimations({ subtree: true }).length).toBe(0);
    // O chat toma o lugar das boas-vindas; uma janela a mais só cabe ao lado dele (cada uma com
    // 720px) numa tela mais larga.
    fireEvent.click(view.getByText('Chat de lá'));
    await page.viewport(1920, 800);
    await painted();
    await painted();
    fireEvent.click(view.getByRole('button', { name: 'Browser' }));
    const frames = areasOf(container).stage?.querySelectorAll('[data-frame]');
    expect(frames?.length).toBe(2);
    expect(frames?.[0]?.getAnimations().length).toBe(0);
    expect(frames?.[1]?.getAnimations().length).toBe(1);
    await page.viewport(1280, 800);
  });

  test('[SHAPPV-BRW-U07] with the sidebar collapsed, the boxes are the same in every phase too', async () => {
    const { state, container, view } = await opened();
    fireEvent.click(view.getByRole('button', { name: 'Hide the sidebar' }));
    await Promise.all(
      container.getAnimations({ subtree: true }).map((animation) => animation.finished),
    );
    const boxes = await boxesOf(container);
    const { asked, waiting, done } = await measuredSwitch(container, state, 'API', 'Chat de lá');
    expect(asked.boxes).toStrictEqual(boxes);
    expect(waiting.boxes).toStrictEqual(boxes);
    expect(done.boxes).toStrictEqual(boxes);
    expect(view.queryByRole('navigation')).toBe(null);
  });

  test('[SHAPPV-BRW-U08] in a narrow window, switching to a slow machine keeps the frames of the machines without the names: right as asked, after the first measure of the new bar, while its data are held and once they come', async () => {
    await page.viewport(NARROW, 800);
    const { state, view } = await opened();
    await painted();
    const before = framesOf(view);
    const held = hold(state);
    fireEvent.click(view.getByTitle('API'));
    const asked = framesOf(view);
    await painted();
    const measured = framesOf(view);
    held.focus.resolve();
    await view.findByRole('button', { name: 'Settings' });
    const waiting = framesOf(view);
    await painted();
    const remeasured = framesOf(view);
    held.world.resolve();
    await view.findByText('Chat de lá');
    await painted();
    const done = framesOf(view);
    await page.viewport(1280, 800);
    expect(before).toStrictEqual(NAMELESS);
    expect([asked, measured, waiting, remeasured, done]).toStrictEqual([
      NAMELESS,
      NAMELESS,
      NAMELESS,
      NAMELESS,
      NAMELESS,
    ]);
  });

  test('[SHAPPV-BRW-U09] in a narrow window, while the remote in focus downloads the version of this app, each new reading of the machines keeps the frames without the names', async () => {
    await page.viewport(NARROW, 800);
    const { state, view } = await opened();
    fireEvent.click(view.getByTitle('API'));
    await view.findByText('Chat de lá');
    await painted();
    const before = framesOf(view);
    downloading(state, 100);
    await view.findByText('Downloading version 0.1.0: 10%');
    const started = framesOf(view);
    await painted();
    const measured = framesOf(view);
    downloading(state, 400);
    await view.findByText('Downloading version 0.1.0: 40%');
    const moved = framesOf(view);
    await painted();
    const remeasured = framesOf(view);
    await page.viewport(1280, 800);
    expect(before).toStrictEqual(NAMELESS);
    expect([started, measured, moved, remeasured]).toStrictEqual([
      NAMELESS,
      NAMELESS,
      NAMELESS,
      NAMELESS,
    ]);
  });

  test('[SHAPPV-BRW-U10] with an account read, the pointer over it opens its details whole inside the window, narrow or wide; in the narrow one the account keeps its box and the frames of the machines go without the names, past the account and the gap of the bar', async () => {
    await page.viewport(NARROW_BESIDE, 800);
    const { container, view } = await opened(PLAN);
    const account = await view.findByRole('button', { name: 'Usage of Assinatura' });
    await painted();
    const narrow = await hovered(account);
    const frames = framesOf(view);
    const { status } = areasOf(container);
    const apart = apartOf(
      boxOf(status?.children[0]),
      boxOf(status?.children[2]?.firstElementChild),
    );
    await page.viewport(1280, 800);
    await painted();
    const wide = await hovered(account);
    expect(narrow.panel).toStrictEqual(INSIDE);
    expect(wide.panel).toStrictEqual(INSIDE);
    expect(narrow.account).toStrictEqual(wide.account);
    expect(frames).toStrictEqual(NAMELESS);
    expect(apart).toBe(true);
  });

  test('[SHAPPV-BRW-U11] with several accounts and only this machine, with its disk and limits, the frame shrinks past the steps that keep its width and stays beside the accounts: in 560 with three and in 720 (the least width of the app) with five, it starts past them and the gap of the bar, and the last account takes the pointer and opens its details whole', async () => {
    const three = await besideAccounts(560, 3, 'tres');
    const five = await besideAccounts(720, 5, 'cinco');
    await page.viewport(1280, 800);
    expect(three).toStrictEqual(BESIDE);
    expect(five).toStrictEqual(BESIDE);
  });

  test('[SHAPPV-BRW-U12] the details of the machine, opened from the keyboard, stay open and keep the focus while the window narrows past a step (the frame goes without the disk): the frame is not mounted again', async () => {
    await page.viewport(1280, 800);
    const { view } = await loaded(3, 'tres');
    const button = await view.findByRole('button', { name: 'Machine usage' });
    await painted();
    const wide = button.textContent?.includes('Disk');
    button.focus();
    await userEvent.keyboard('{Enter}');
    const pressed = button.getAttribute('aria-expanded');
    await page.viewport(560, 800);
    await diskless(view);
    const after = view.getByRole('button', { name: 'Machine usage' });
    const expanded = after.getAttribute('aria-expanded');
    const focused = document.activeElement;
    await page.viewport(1280, 800);
    expect([wide, pressed]).toStrictEqual([true, 'true']);
    expect(after).toBe(button);
    expect(expanded).toBe('true');
    expect(focused).toBe(button);
  });
});
