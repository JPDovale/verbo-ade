import { describe, expect, test } from 'vitest';
import type {
  Bounds,
  BrowserAction,
  BrowserCommand,
} from '../../../../../shared/schemas/browser.schema';
import { WebContentsAdapter, type PageSource } from './web-contents.adapter';

type Events = Parameters<PageSource['create']>[0];

/** Uma página de mentira: anota o que pediram a ela e responde o roteiro. */
interface FakePage {
  readonly events: Events;
  readonly sent: (readonly [string, unknown])[];
  readonly shown: (readonly [Bounds, boolean])[];
  readonly loaded: string[];
  readonly moves: string[];
  readonly state: { url: string; title: string; loading: boolean; destroyed: boolean };
}

interface Script {
  /** As respostas do `Runtime.evaluate`, em ordem (as de todas as páginas). */
  readonly values?: unknown[];
  /** Os títulos das páginas, pelo endereço. */
  readonly titles?: Readonly<Record<string, string>>;
  /** Os endereços que não carregam, com o motivo. */
  readonly failures?: Readonly<Record<string, string>>;
  /** Os endereços que nunca terminam de carregar. */
  readonly hanging?: readonly string[];
  /** As esperas que acabam, por duração (as outras acabam na hora; a de 30s, nunca). */
  readonly waits?: Readonly<Record<number, () => Promise<void>>>;
}

const resolved = (): Promise<void> => Promise.resolve();
const never = (): Promise<void> => new Promise(() => {});

function fakeSource(script: Script = {}): { source: PageSource; pages: FakePage[] } {
  const pages: FakePage[] = [];
  const values = script.values ?? [];
  const outcomes = Object.fromEntries(
    Object.entries(script.failures ?? {}).map(([url, why]) => [
      url,
      () => Promise.reject(new Error(why)),
    ]),
  );
  const stuck = Object.fromEntries((script.hanging ?? []).map((url) => [url, never]));
  const waits: Readonly<Record<number, () => Promise<void>>> = { 30_000: never, ...script.waits };
  const answers: Readonly<Record<string, () => unknown>> = {
    'Runtime.evaluate': () => values.shift(),
  };
  const source: PageSource = {
    create: (events) => {
      const fake: FakePage = {
        events,
        sent: [],
        shown: [],
        loaded: [],
        moves: [],
        state: { url: '', title: '', loading: false, destroyed: false },
      };
      pages.push(fake);
      return {
        load: (url) => {
          fake.loaded.push(url);
          fake.state.url = url;
          fake.state.title = script.titles?.[url] ?? '';
          return (outcomes[url] ?? stuck[url] ?? resolved)();
        },
        back: () => void fake.moves.push('back'),
        forward: () => void fake.moves.push('forward'),
        reload: () => void fake.moves.push('reload'),
        stop: () => void fake.moves.push('stop'),
        url: () => fake.state.url,
        title: () => fake.state.title,
        loading: () => fake.state.loading,
        canGoBack: () => fake.loaded.length > 1,
        canGoForward: () => false,
        show: (bounds, visible) => void fake.shown.push([bounds, visible]),
        send: (method, params) => {
          fake.sent.push([method, params]);
          return Promise.resolve((answers[method] ?? (() => ({})))());
        },
        capture: () => Promise.resolve({ mediaType: 'image/jpeg', data: '/9j/AA==' }),
        destroy: () => {
          fake.state.destroyed = true;
        },
      };
    },
    sleep: (ms) => (waits[ms] ?? resolved)(),
  };
  return { source, pages };
}

/** Um valor que o script da página devolveu. */
function value(of: unknown): unknown {
  return { result: { value: of } };
}

const SHOP = { chat: 'loja', title: 'Conferir a loja' };
const DOCS = { chat: 'docs', title: 'Revisar a documentação' };
const AREA = { x: 393, y: 156, width: 798, height: 603 };
const PARKED = { x: 0, y: 0, width: 1280, height: 800 };

function command(action: BrowserAction, extra: Partial<BrowserCommand> = {}): BrowserCommand {
  return { id: 'c1', owner: SHOP, action, ...extra };
}

/** Os comandos do protocolo, sem os que ligam os domínios ao criar a página. */
function inputs(page: FakePage | undefined): (readonly [string, unknown])[] {
  return (page?.sent ?? []).filter(([method]) => !method.endsWith('.enable'));
}

describe('WebContentsAdapter (the person)', () => {
  test('[WEBCON-BUS-U01] a tab of the person opens on show, at the address typed: localhost in http, a domain in https, the rest is a search', () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    expect(browser.open('localhost:5173/loja')).toStrictEqual({
      ok: true,
      value: {
        tabs: [
          {
            id: 'b1',
            url: 'http://localhost:5173/loja',
            title: '',
            loading: false,
            back: false,
            forward: false,
            owner: null,
          },
        ],
        active: 'b1',
        driven: 0,
      },
    });
    browser.open('example.com');
    browser.open('como fazer bolo');
    browser.open('https://verbo.dev/a');
    browser.open('api.local:8080/x');
    browser.open();
    expect(pages.map((page) => page.loaded)).toStrictEqual([
      ['http://localhost:5173/loja'],
      ['https://example.com'],
      ['https://duckduckgo.com/?q=como%20fazer%20bolo'],
      ['https://verbo.dev/a'],
      ['http://api.local:8080/x'],
      [],
    ]);
    expect(pages[0]?.sent.map(([method]) => method)).toStrictEqual([
      'Runtime.enable',
      'Log.enable',
      'Network.enable',
      'Page.enable',
    ]);
  });

  test('[WEBCON-BUS-U02] the tab given goes to the area of the window, not the active one; the others stay hidden at the same size, and parked while there is no area', () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    browser.open();
    expect(pages[0]?.shown.at(-1)).toStrictEqual([PARKED, false]);
    browser.place(AREA, 'b1');
    expect(pages[0]?.shown.at(-1)).toStrictEqual([AREA, true]);
    browser.open();
    expect(pages[0]?.shown.at(-1)).toStrictEqual([AREA, true]);
    expect(pages[1]?.shown.at(-1)).toStrictEqual([AREA, false]);
    browser.place(AREA, 'b2');
    expect(pages[0]?.shown.at(-1)).toStrictEqual([AREA, false]);
    expect(pages[1]?.shown.at(-1)).toStrictEqual([AREA, true]);
    browser.place({ ...AREA, width: 0 }, 'b2');
    expect(pages[1]?.shown.at(-1)).toStrictEqual([PARKED, false]);
    browser.place(AREA, 'b2');
    browser.place(null, 'b2');
    expect(pages[1]?.shown.at(-1)).toStrictEqual([PARKED, false]);
    browser.place(AREA, null);
    expect(pages.map((page) => page.shown.at(-1))).toStrictEqual([
      [AREA, false],
      [AREA, false],
    ]);
    browser.place(AREA, 'b9');
    expect(pages.map((page) => page.shown.at(-1))).toStrictEqual([
      [AREA, false],
      [AREA, false],
    ]);
  });

  test('[WEBCON-BUS-U03] selects, closes and moves a tab; closing the one on show shows the last; an unknown tab is an error', () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    browser.open();
    browser.open();
    expect(browser.select('b1').ok).toBe(true);
    const selected = browser.state();
    expect(selected.ok && selected.value.active).toBe('b1');
    browser.go('b1', 'back');
    browser.go('b1', 'forward');
    browser.go('b1', 'reload');
    browser.go('b1', 'stop');
    browser.go('b1', 'example.com');
    expect(pages[0]?.moves).toStrictEqual(['back', 'forward', 'reload', 'stop']);
    expect(pages[0]?.loaded).toStrictEqual(['https://example.com']);
    const closed = browser.close('b1');
    expect(closed.ok && closed.value.active).toBe('b2');
    expect(closed.ok && closed.value.tabs.map((tab) => tab.id)).toStrictEqual(['b2']);
    expect(pages[0]?.state.destroyed).toBe(true);
    const missing = { ok: false, error: { code: 'no-tab', message: 'A aba b9 não existe.' } };
    expect(browser.select('b9')).toStrictEqual(missing);
    expect(browser.close('b9')).toStrictEqual(missing);
    expect(browser.go('b9', 'back')).toStrictEqual(missing);
  });
});

describe('WebContentsAdapter (the agents)', () => {
  test('[WEBCON-BUS-U04] navigating opens the tab of the chat on show, counts the drive and tells what loaded', async () => {
    const { source, pages } = fakeSource({ titles: { 'http://localhost:5173': 'Loja' } });
    const browser = new WebContentsAdapter(source);
    browser.place(AREA, null);
    expect(
      await browser.perform(command({ kind: 'navigate', to: 'localhost:5173' })),
    ).toStrictEqual({ ok: true, value: { text: 'Carregou: http://localhost:5173 — Loja' } });
    const state = browser.state();
    expect(state.ok && state.value.tabs[0]?.owner).toStrictEqual(SHOP);
    expect(state.ok && [state.value.active, state.value.driven]).toStrictEqual(['b1', 1]);
    // A aba que um agente ativa não toma a área: quem a pede é a janela do contexto dela.
    expect(pages[0]?.shown.at(-1)).toStrictEqual([AREA, false]);
    browser.place(AREA, 'b1');
    expect(pages[0]?.shown.at(-1)).toStrictEqual([AREA, true]);
  });

  test('[WEBCON-BUS-U05] a page that does not load says why; a redirect is not a failure; only web, file and about addresses open', async () => {
    const { source, pages } = fakeSource({
      failures: {
        'http://localhost:3000': "ERR_CONNECTION_REFUSED (-102) loading 'http://localhost:3000/'",
        'https://example.com': 'ERR_ABORTED (-3)',
      },
    });
    const browser = new WebContentsAdapter(source);
    expect(
      await browser.perform(command({ kind: 'navigate', to: 'localhost:3000' })),
    ).toStrictEqual({
      ok: true,
      value: {
        text: "Não carregou http://localhost:3000: ERR_CONNECTION_REFUSED (-102) loading 'http://localhost:3000/'",
      },
    });
    expect(await browser.perform(command({ kind: 'navigate', to: 'example.com' }))).toStrictEqual({
      ok: true,
      value: { text: 'Carregou: https://example.com' },
    });
    expect(
      await browser.perform(command({ kind: 'navigate', to: 'javascript:alert(1)' })),
    ).toStrictEqual({
      ok: true,
      value: { text: 'O navegador não abre javascript:alert(1): só http, https, file e about.' },
    });
    expect(pages[0]?.loaded).toStrictEqual(['http://localhost:3000', 'https://example.com']);
  });

  test('[WEBCON-BUS-U20] a page that takes more than 30 seconds is said to be still loading', async () => {
    const { source } = fakeSource({ hanging: ['https://lento.dev'], waits: { 30_000: resolved } });
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'navigate', to: 'lento.dev' }))).toStrictEqual({
      ok: true,
      value: { text: 'Ainda carregando depois de 30s: https://lento.dev' },
    });
  });

  test('[WEBCON-BUS-U06] each chat keeps using its last tab, another tab only when it says so, and the title of the chat follows the newest command', async () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    await browser.perform(
      command({ kind: 'navigate', to: 'a.com' }, { owner: { ...SHOP, title: '' } }),
    );
    await browser.perform(command({ kind: 'navigate', to: 'b.com' }, { owner: DOCS }));
    await browser.perform(command({ kind: 'navigate', to: 'c.com' }));
    await browser.perform(command({ kind: 'navigate', to: 'd.com' }, { tab: 'b2' }));
    expect(pages.map((page) => page.loaded)).toStrictEqual([
      ['https://a.com', 'https://c.com'],
      ['https://b.com', 'https://d.com'],
    ]);
    const state = browser.state();
    expect(state.ok && state.value.tabs.map((tab) => tab.owner)).toStrictEqual([SHOP, DOCS]);
    expect(await browser.perform(command({ kind: 'read' }, { tab: 'b9' }))).toStrictEqual({
      ok: true,
      value: { text: 'A aba b9 não existe.' },
    });
  });

  test('[WEBCON-BUS-U07] lists the tabs with whose they are and the one on show; opens, selects and closes tabs of the chat', async () => {
    const { source } = fakeSource({ titles: { 'https://a.com': 'A' } });
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'tabs' }))).toStrictEqual({
      ok: true,
      value: { text: 'Nenhuma aba aberta: browser_navigate abre a desta conversa.' },
    });
    expect(await browser.perform(command({ kind: 'close' }))).toStrictEqual({
      ok: true,
      value: { text: 'Esta conversa não tem aba.' },
    });
    browser.open();
    await browser.perform(command({ kind: 'open' }, { owner: DOCS }));
    expect(await browser.perform(command({ kind: 'open', url: 'a.com' }))).toStrictEqual({
      ok: true,
      value: { text: 'Aba b3 aberta. Carregou: https://a.com — A' },
    });
    expect(await browser.perform(command({ kind: 'select' }, { tab: 'b2' }))).toStrictEqual({
      ok: true,
      value: { text: 'A aba b2 está à mostra: about:blank' },
    });
    expect(await browser.perform(command({ kind: 'tabs' }))).toStrictEqual({
      ok: true,
      value: {
        text: [
          'Abas (3; * à mostra):',
          '  b1 [da pessoa] about:blank',
          '* b2 [de "Revisar a documentação"] about:blank',
          '  b3 [desta conversa] https://a.com — A',
        ].join('\n'),
      },
    });
    expect(await browser.perform(command({ kind: 'close' }))).toStrictEqual({
      ok: true,
      value: { text: 'A aba b3 foi fechada.' },
    });
  });

  test('[WEBCON-BUS-U08] reads the page: the elements with their references and the text, or only what has the word asked', async () => {
    const page = {
      url: 'http://localhost:5173/',
      title: 'Loja',
      elements: ['[e1] link "Início" -> /', '[e2] button "Comprar"'],
      text: 'Loja\nComprar agora',
      cut: true,
    };
    const { source, pages } = fakeSource({
      values: [value(page), value({ ...page, elements: [], text: '', title: '', cut: false })],
    });
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'read' }))).toStrictEqual({
      ok: true,
      value: {
        text: [
          'Página: Loja',
          'Endereço: http://localhost:5173/',
          'Elementos (2; as referências valem até a próxima leitura):',
          '[e1] link "Início" -> /',
          '[e2] button "Comprar"',
          'Texto:',
          'Loja\nComprar agora\n(o texto continua; peça um find para achar o resto)',
        ].join('\n'),
      },
    });
    expect(
      await browser.perform(command({ kind: 'read', find: 'pagar', max: 5000 })),
    ).toStrictEqual({
      ok: true,
      value: {
        text: [
          'Página: (sem título)',
          'Endereço: http://localhost:5173/',
          'Elementos com "pagar" (0; as referências valem até a próxima leitura):',
          '(nenhum)',
          'Linhas com "pagar":',
          '(vazio)',
        ].join('\n'),
      },
    });
    const asked = JSON.stringify(inputs(pages[0])[1]);
    expect(asked.includes('({\\"find\\":\\"pagar\\",\\"max\\":5000})')).toBe(true);
    expect(asked.endsWith('"awaitPromise":true,"returnByValue":true}]')).toBe(true);
  });

  test('[WEBCON-BUS-U09] clicks an element at its center like a mouse, twice for a double click, or a point; a missing element or point is said', async () => {
    const { source, pages } = fakeSource({
      values: [value({ x: 120, y: 48 }), value(null)],
      titles: { 'https://a.com': 'A' },
    });
    const browser = new WebContentsAdapter(source);
    await browser.perform(command({ kind: 'navigate', to: 'a.com' }));
    expect(
      await browser.perform(command({ kind: 'click', ref: 'e2', double: true })),
    ).toStrictEqual({ ok: true, value: { text: 'Clicou em e2. Agora: https://a.com — A' } });
    const at = { x: 120, y: 48 };
    expect(inputs(pages[0]).slice(1)).toStrictEqual([
      ['Input.dispatchMouseEvent', { type: 'mouseMoved', ...at }],
      [
        'Input.dispatchMouseEvent',
        { type: 'mousePressed', buttons: 1, ...at, button: 'left', clickCount: 1 },
      ],
      [
        'Input.dispatchMouseEvent',
        { type: 'mouseReleased', buttons: 0, ...at, button: 'left', clickCount: 1 },
      ],
      [
        'Input.dispatchMouseEvent',
        { type: 'mousePressed', buttons: 1, ...at, button: 'left', clickCount: 2 },
      ],
      [
        'Input.dispatchMouseEvent',
        { type: 'mouseReleased', buttons: 0, ...at, button: 'left', clickCount: 2 },
      ],
    ]);
    expect(await browser.perform(command({ kind: 'click', ref: 'e7' }))).toStrictEqual({
      ok: true,
      value: { text: 'O elemento e7 sumiu: leia a página de novo.' },
    });
    expect(await browser.perform(command({ kind: 'click', x: 10 }))).toStrictEqual({
      ok: true,
      value: { text: 'Diga a referência do elemento, ou x e y.' },
    });
    expect(await browser.perform(command({ kind: 'click', x: 10, y: 20 }))).toStrictEqual({
      ok: true,
      value: { text: 'Clicou em (10, 20). Agora: https://a.com — A' },
    });
  });

  test('[WEBCON-BUS-U10] a page that asks for a new window opens it in a tab of the same owner, on show', async () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    await browser.perform(command({ kind: 'navigate', to: 'a.com' }));
    pages[0]?.events.popup('https://a.com/ajuda');
    browser.open();
    pages[2]?.events.popup('https://b.com/');
    const state = browser.state();
    expect(state.ok && state.value.tabs.map((tab) => [tab.id, tab.url, tab.owner])).toStrictEqual([
      ['b1', 'https://a.com', SHOP],
      ['b2', 'https://a.com/ajuda', SHOP],
      ['b3', '', null],
      ['b4', 'https://b.com/', null],
    ]);
    expect(state.ok && [state.value.active, state.value.driven]).toStrictEqual(['b4', 2]);
  });

  test('[WEBCON-BUS-U11] types in a field like a keyboard, clearing it and pressing Enter when asked; without a field, where the focus is', async () => {
    const { source, pages } = fakeSource({ values: [value(true), value(false)] });
    const browser = new WebContentsAdapter(source);
    expect(
      await browser.perform(
        command({ kind: 'type', ref: 'e3', text: 'ana@loja.dev', clear: true, submit: true }),
      ),
    ).toStrictEqual({ ok: true, value: { text: 'Digitou 12 caractere(s). Agora: about:blank' } });
    const focused = JSON.stringify(inputs(pages[0])[0]);
    expect(focused.includes('({\\"ref\\":\\"e3\\",\\"clear\\":true})')).toBe(true);
    expect(inputs(pages[0]).slice(1)).toStrictEqual([
      ['Input.insertText', { text: 'ana@loja.dev' }],
      [
        'Input.dispatchKeyEvent',
        {
          key: 'Enter',
          code: 'Enter',
          modifiers: 0,
          windowsVirtualKeyCode: 13,
          type: 'keyDown',
          text: '\r',
        },
      ],
      [
        'Input.dispatchKeyEvent',
        { key: 'Enter', code: 'Enter', modifiers: 0, windowsVirtualKeyCode: 13, type: 'keyUp' },
      ],
    ]);
    expect(await browser.perform(command({ kind: 'type', ref: 'e9', text: 'x' }))).toStrictEqual({
      ok: true,
      value: { text: 'O elemento e9 sumiu: leia a página de novo.' },
    });
    await browser.perform(command({ kind: 'type', text: '', clear: true }));
    expect(
      inputs(pages[0])
        .slice(-4)
        .map(([, params]) => params),
    ).toStrictEqual([
      { key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65, type: 'rawKeyDown' },
      { key: 'a', code: 'KeyA', modifiers: 2, windowsVirtualKeyCode: 65, type: 'keyUp' },
      {
        key: 'Backspace',
        code: 'Backspace',
        modifiers: 0,
        windowsVirtualKeyCode: 8,
        type: 'rawKeyDown',
      },
      {
        key: 'Backspace',
        code: 'Backspace',
        modifiers: 0,
        windowsVirtualKeyCode: 8,
        type: 'keyUp',
      },
    ]);
  });

  test('[WEBCON-BUS-U12] presses a key or a shortcut, and says when it does not know the key', async () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'press', key: 'Shift+Tab' }))).toStrictEqual({
      ok: true,
      value: { text: 'Apertou Shift+Tab. Agora: about:blank' },
    });
    expect(inputs(pages[0]).map(([, params]) => params)).toStrictEqual([
      { key: 'Tab', code: 'Tab', modifiers: 8, windowsVirtualKeyCode: 9, type: 'rawKeyDown' },
      { key: 'Tab', code: 'Tab', modifiers: 8, windowsVirtualKeyCode: 9, type: 'keyUp' },
    ]);
    expect(await browser.perform(command({ kind: 'press', key: 'hyper+q' }))).toStrictEqual({
      ok: true,
      value: { text: 'O navegador não conhece a tecla hyper+q.' },
    });
  });

  test('[WEBCON-BUS-U13] scrolls with the wheel from the middle of the page and says where it is; or brings an element into view', async () => {
    const viewport = { width: 800, height: 600, y: 0, max: 2400 };
    const { source, pages } = fakeSource({
      values: [value(viewport), value({ ...viewport, y: 500 }), value({ x: 1, y: 2 }), value(null)],
    });
    const browser = new WebContentsAdapter(source);
    expect(
      await browser.perform(command({ kind: 'scroll', direction: 'down', amount: 5 })),
    ).toStrictEqual({
      ok: true,
      value: { text: 'Rolou para down: a página está em 500 de 2400 pixels de altura.' },
    });
    expect(inputs(pages[0])[1]).toStrictEqual([
      'Input.dispatchMouseEvent',
      { type: 'mouseWheel', x: 400, y: 300, deltaX: 0, deltaY: 500 },
    ]);
    expect(
      await browser.perform(command({ kind: 'scroll', direction: 'up', ref: 'e4' })),
    ).toStrictEqual({ ok: true, value: { text: 'O elemento e4 está à vista.' } });
    expect(
      await browser.perform(command({ kind: 'scroll', direction: 'up', ref: 'e5' })),
    ).toStrictEqual({ ok: true, value: { text: 'O elemento e5 sumiu: leia a página de novo.' } });
  });

  test('[WEBCON-BUS-U14] runs a script with await and answers its value in JSON, its description, or its error; a long value is cut', async () => {
    const { source, pages } = fakeSource({
      values: [
        value({ itens: 2 }),
        { result: { description: 'HTMLDivElement' } },
        {
          result: {},
          exceptionDetails: { text: 'Uncaught', exception: { description: 'ReferenceError: x' } },
        },
        value('a'.repeat(20_001)),
      ],
    });
    const browser = new WebContentsAdapter(source);
    expect(
      await browser.perform(command({ kind: 'evaluate', script: 'await carrinho()' })),
    ).toStrictEqual({ ok: true, value: { text: '{\n  "itens": 2\n}' } });
    expect(inputs(pages[0])[0]).toStrictEqual([
      'Runtime.evaluate',
      {
        expression: 'await carrinho()',
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
        replMode: true,
      },
    ]);
    expect(await browser.perform(command({ kind: 'evaluate', script: 'div' }))).toStrictEqual({
      ok: true,
      value: { text: 'HTMLDivElement' },
    });
    expect(await browser.perform(command({ kind: 'evaluate', script: 'x' }))).toStrictEqual({
      ok: true,
      value: { text: 'Erro: ReferenceError: x' },
    });
    const long = await browser.perform(command({ kind: 'evaluate', script: 'longo' }));
    expect(long.ok && long.value.text).toBe(`"${'a'.repeat(19_999)}\n(cortado)`);
  });

  test('[WEBCON-BUS-U15] keeps what the page logged: the console, the errors, the requests and the navigations, with the filters asked', async () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'logs', source: 'console' }))).toStrictEqual({
      ok: true,
      value: { text: 'Nada no console.' },
    });
    const emit = pages[0]?.events.protocol ?? (() => {});
    emit('Page.frameNavigated', { frame: { url: 'http://localhost:5173/' } });
    emit('Page.frameNavigated', { frame: { url: 'about:srcdoc', parentId: 'f1' } });
    emit('Runtime.consoleAPICalled', {
      type: 'log',
      args: [{ value: 'carrinho' }, { value: { itens: 2 } }, { description: 'Array(2)' }, {}],
    });
    emit('Runtime.exceptionThrown', {
      exceptionDetails: { text: 'Uncaught', exception: { description: 'TypeError: x is null' } },
    });
    emit('Log.entryAdded', { entry: { level: 'warning', text: 'Cookie bloqueado' } });
    emit('Network.requestWillBeSent', {
      requestId: 'r1',
      request: { url: '/api/itens', method: 'GET' },
    });
    emit('Network.requestWillBeSent', {
      requestId: 'r2',
      request: { url: '/api/pagar', method: 'POST' },
    });
    emit('Network.requestWillBeSent', {
      requestId: 'r3',
      request: { url: '/img.png', method: 'GET' },
    });
    emit('Network.requestWillBeSent', {
      requestId: 'r4',
      request: { url: '/lento', method: 'GET' },
    });
    emit('Network.responseReceived', { requestId: 'r1', response: { status: 200 } });
    emit('Network.responseReceived', { requestId: 'r2', response: { status: 500 } });
    emit('Network.loadingFailed', { requestId: 'r3', errorText: 'net::ERR_FAILED' });
    emit('Network.loadingFailed', { requestId: 'r9', errorText: 'net::ERR_FAILED' });
    emit('Runtime.consoleAPICalled', { nothing: true });
    expect(await browser.perform(command({ kind: 'logs', source: 'console' }))).toStrictEqual({
      ok: true,
      value: {
        text: [
          '--- navegou para http://localhost:5173/ ---',
          '[log] carrinho {"itens":2} Array(2) ',
          '[error] TypeError: x is null',
          '[warning] Cookie bloqueado',
        ].join('\n'),
      },
    });
    expect(
      await browser.perform(command({ kind: 'logs', source: 'console', errors: true })),
    ).toStrictEqual({ ok: true, value: { text: '[error] TypeError: x is null' } });
    expect(await browser.perform(command({ kind: 'logs', source: 'network' }))).toStrictEqual({
      ok: true,
      value: {
        text: [
          'GET /api/itens 200',
          'POST /api/pagar 500',
          'GET /img.png net::ERR_FAILED',
          'GET /lento …',
        ].join('\n'),
      },
    });
    expect(
      await browser.perform(
        command({ kind: 'logs', source: 'network', errors: true, filter: 'api' }),
      ),
    ).toStrictEqual({ ok: true, value: { text: 'POST /api/pagar 500' } });
  });

  test('[WEBCON-BUS-U16] keeps the last 500 lines of the console and shows the last 200', async () => {
    const { source, pages } = fakeSource();
    const browser = new WebContentsAdapter(source);
    browser.open();
    Array.from({ length: 501 }, (_, index) =>
      pages[0]?.events.protocol('Runtime.consoleAPICalled', {
        type: 'log',
        args: [{ value: `linha ${String(index)}` }],
      }),
    );
    const shown = await browser.perform(
      command({ kind: 'logs', source: 'console' }, { tab: 'b1' }),
    );
    const lines = String(shown.ok && shown.value.text).split('\n');
    expect(lines.length).toBe(201);
    expect(lines[0]).toBe('(as últimas 200 de 500)');
    expect(lines.at(-1)).toBe('[log] linha 500');
  });

  test('[WEBCON-BUS-U17] waits the seconds asked, or until a text shows up (or does not, in time)', async () => {
    const { source } = fakeSource({
      values: [value(false), value(true), value(false), value(false)],
    });
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'wait', seconds: 2 }))).toStrictEqual({
      ok: true,
      value: { text: 'Esperou 2s. Agora: about:blank' },
    });
    expect(await browser.perform(command({ kind: 'wait', text: 'Pronto' }))).toStrictEqual({
      ok: true,
      value: { text: '"Pronto" apareceu.' },
    });
    expect(
      await browser.perform(command({ kind: 'wait', text: 'Pago', seconds: 1 })),
    ).toStrictEqual({ ok: true, value: { text: '"Pago" não apareceu em 1s. Agora: about:blank' } });
  });

  test('[WEBCON-BUS-U18] a screenshot is the image of the page with the tab and its address', async () => {
    const { source } = fakeSource({ titles: { 'https://a.com': 'A' } });
    const browser = new WebContentsAdapter(source);
    await browser.perform(command({ kind: 'navigate', to: 'a.com' }));
    expect(await browser.perform(command({ kind: 'screenshot' }))).toStrictEqual({
      ok: true,
      value: {
        text: 'Captura da aba b1: https://a.com — A',
        image: { mediaType: 'image/jpeg', data: '/9j/AA==' },
      },
    });
  });

  test('[WEBCON-BUS-U19] what breaks in the page comes back as the text of the reply', async () => {
    const { source } = fakeSource({
      values: [{ result: {}, exceptionDetails: { text: 'Uncaught SyntaxError' } }, value({ x: 1 })],
    });
    const browser = new WebContentsAdapter(source);
    expect(await browser.perform(command({ kind: 'read' }))).toStrictEqual({
      ok: true,
      value: { text: 'O navegador não conseguiu: Uncaught SyntaxError' },
    });
    const broken = await browser.perform(command({ kind: 'click', ref: 'e1' }));
    expect(broken.ok && broken.value.text.startsWith('O navegador não conseguiu: ')).toBe(true);
  });
});
