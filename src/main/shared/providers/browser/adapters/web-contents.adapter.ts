import { z } from 'zod';
import type { AppError } from '../../../../../shared/kernel/error';
import { keystrokeOf, type Keystroke } from '../../../../../shared/kernel/keys';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type {
  Bounds,
  BrowserAction,
  BrowserCommand,
  BrowserReply,
  BrowserState,
  Destination,
  TabId,
  TabOwner,
} from '../../../../../shared/schemas/browser.schema';
import { BrowserProvider } from '../browser.provider';

/** Uma captura da parte visível de uma página, no tamanho dela em pixels da página. */
interface Capture {
  readonly mediaType: 'image/png' | 'image/jpeg';
  readonly data: string;
}

/** A parte de uma página do Electron (uma `WebContentsView`) que o adapter usa. */
interface Page {
  /** Carrega um endereço; rejeita com o motivo quando a página não carrega. */
  load(url: string): Promise<void>;
  back(): void;
  forward(): void;
  reload(): void;
  stop(): void;
  url(): string;
  title(): string;
  loading(): boolean;
  canGoBack(): boolean;
  canGoForward(): boolean;
  /** Põe a página nesse lugar da janela do app, à mostra ou escondida. */
  show(bounds: Bounds, visible: boolean): void;
  /** Um comando do protocolo do Chromium (o debugger da página): o resultado dele. */
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  capture(): Promise<Capture>;
  destroy(): void;
}

/** O que a página conta ao adapter. */
interface PageEvents {
  /** Um evento do protocolo do Chromium (o console, a rede, a navegação). */
  readonly protocol: (method: string, params: unknown) => void;
  /** A página pediu uma janela nova (um link para outra aba, `window.open`). */
  readonly popup: (url: string) => void;
  /** A página mudou do jeito que as abas mostram (navegou, começou ou parou de carregar, o título). */
  readonly changed: () => void;
}

/** De onde vêm as páginas, e como esperar (os specs esperam sem relógio). */
export interface PageSource {
  create(events: PageEvents): Page;
  sleep?(ms: number): Promise<void>;
}

/** Um pedido de rede de uma página. */
interface Request {
  readonly id: string;
  readonly line: string;
  status?: number;
  failed?: string;
}

/** Uma aba: a página, de quem ela é, o que ela registrou e quando o dono a usou por último. */
interface Tab {
  readonly id: TabId;
  /** O dono (o título do chat dele acompanha o pedido mais recente). */
  owner: TabOwner | null;
  readonly page: Page;
  readonly console: string[];
  readonly network: Request[];
  used: number;
}

/** O tamanho das páginas enquanto a janela do navegador não aparece (o de uma tela comum). */
const PARKED: Bounds = { x: 0, y: 0, width: 1280, height: 800 };
/** Quanto do console e da rede cada aba guarda. */
const KEEP = 500;
/** Quantas linhas do console ou da rede voltam ao modelo. */
const SHOWN = 200;
/** Quanto esperar uma página carregar. */
const LOAD_MS = 30_000;
/** O tanto do valor de um script que volta ao modelo. */
const VALUE = 20_000;
/** Os endereços que um agente pode abrir. */
const SCHEMES = /^(?:https?|file|about|data):/i;

/** O endereço de algo digitado: com o esquema, localhost/IP em http, um domínio em https, o resto é busca. */
function addressOf(typed: string): string {
  const text = typed.trim();
  const local =
    /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:[/?#]|$)/i;
  if (local.test(text)) return `http://${text}`;
  const hostPort = /^[\w.-]+:\d+(?:[/?#]|$)/.test(text);
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !hostPort) return text;
  // Um host com porta (myapp.test:3000) é um servidor de desenvolvimento: http.
  if (hostPort) return `http://${text}`;
  if (!/\s/.test(text) && /^[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:[/?#]|$)/i.test(text))
    return `https://${text}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
}

/** Lê a página: os elementos com que dá para interagir, cada um com a referência, e o texto. */
const READ = `(args) => {
  const refs = new Map(); window.__verboRefs = refs;
  const query = 'a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=option],[role=switch],[role=combobox],[role=textbox],[role=searchbox],[contenteditable=""],[contenteditable=true],[onclick],[tabindex]:not([tabindex="-1"])';
  const shown = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return (r.width > 0 || r.height > 0) && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[aria-hidden=true]'); };
  const roles = { A: 'link', BUTTON: 'button', SELECT: 'combobox', TEXTAREA: 'textbox', SUMMARY: 'button' };
  const inputs = { checkbox: 'checkbox', radio: 'radio', submit: 'button', button: 'button', reset: 'button', range: 'slider', file: 'file' };
  const roleOf = (el) => el.getAttribute('role') || roles[el.tagName] || (el.tagName === 'INPUT' ? inputs[el.type] || 'textbox' : el.isContentEditable ? 'textbox' : el.tagName.toLowerCase());
  const clean = (t) => String(t || '').replace(/\\s+/g, ' ').trim().slice(0, 120);
  const nameOf = (el) => clean(el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('alt') || el.getAttribute('title') || el.getAttribute('placeholder') || el.innerText || (el.type === 'submit' ? el.value : ''));
  const find = args.find ? args.find.toLowerCase() : null;
  const elements = [];
  for (const el of document.querySelectorAll(query)) {
    if (elements.length >= 400 || !shown(el)) continue;
    const extra = [];
    if (el.tagName === 'A') extra.push('-> ' + el.getAttribute('href'));
    if (el.tagName !== 'BUTTON' && el.type !== 'submit' && el.type !== 'button' && 'value' in el && el.value) extra.push('= ' + JSON.stringify(String(el.value).slice(0, 80)));
    if (el.checked) extra.push('(marcado)');
    if (el.disabled) extra.push('(desligado)');
    const line = roleOf(el) + ' ' + JSON.stringify(nameOf(el)) + (extra.length ? ' ' + extra.join(' ') : '');
    if (find && !line.toLowerCase().includes(find)) continue;
    const ref = 'e' + (refs.size + 1); refs.set(ref, el); elements.push('[' + ref + '] ' + line);
  }
  const all = document.body ? document.body.innerText : '';
  const text = find ? all.split('\\n').filter((l) => l.toLowerCase().includes(find)).join('\\n') : all;
  return { url: location.href, title: document.title, elements, text: text.slice(0, args.max), cut: text.length > args.max };
}`;

/** Leva o elemento da referência à vista e devolve o centro dele (ou `null`, se sumiu). */
const POINT = `(ref) => {
  const el = window.__verboRefs && window.__verboRefs.get(ref);
  if (!el || !el.isConnected) return null;
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
}`;

/** Põe o foco no elemento da referência (e seleciona o que ele tem, para trocar). */
const FOCUS = `(args) => {
  const el = window.__verboRefs && window.__verboRefs.get(args.ref);
  if (!el || !el.isConnected) return false;
  el.scrollIntoView({ block: 'center' }); el.focus();
  if (args.clear && typeof el.select === 'function') el.select();
  else if (args.clear) { const range = document.createRange(); range.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
  return true;
}`;

/** O tamanho da área visível e onde a rolagem está. */
const VIEWPORT = `() => ({ width: innerWidth, height: innerHeight, y: Math.round(scrollY), max: document.documentElement.scrollHeight })`;

/** A página tem o texto. */
const HAS_TEXT = `(text) => Boolean(document.body && document.body.innerText.includes(text))`;

const evaluated = z.object({
  result: z.object({ value: z.unknown().optional(), description: z.string().optional() }),
  exceptionDetails: z
    .object({
      text: z.string(),
      exception: z.object({ description: z.string().optional() }).optional(),
    })
    .optional(),
});

const readSchema = z.object({
  url: z.string(),
  title: z.string(),
  elements: z.array(z.string()),
  text: z.string(),
  cut: z.boolean(),
});
const pointSchema = z.object({ x: z.number(), y: z.number() }).nullable();
const viewportSchema = z.object({
  width: z.number(),
  height: z.number(),
  y: z.number(),
  max: z.number(),
});

/** Os eventos do protocolo que viram registro do console ou da rede. */
const consoleCall = z.object({
  type: z.string(),
  args: z.array(
    z.object({
      value: z.unknown().optional(),
      description: z.string().optional(),
      unserializableValue: z.string().optional(),
    }),
  ),
});
const thrown = z.object({
  exceptionDetails: z.object({
    text: z.string(),
    exception: z.object({ description: z.string().optional() }).optional(),
  }),
});
const logEntry = z.object({ entry: z.object({ level: z.string(), text: z.string() }) });
const requestSent = z.object({
  requestId: z.string(),
  request: z.object({ url: z.string(), method: z.string() }),
});
const responseCame = z.object({
  requestId: z.string(),
  response: z.object({ status: z.number() }),
});
const loadFailed = z.object({ requestId: z.string(), errorText: z.string() });
const navigated = z.object({
  frame: z.object({ url: z.string(), parentId: z.string().optional() }),
});

/** O pedido de rede de uma aba, pelo id do protocolo (o último com ele). */
function requestOf(tab: Tab, id: string): Request | undefined {
  return tab.network.findLast((item) => item.id === id);
}

/** Como cada evento do protocolo entra no registro da aba (o console e a rede). */
const RECORDERS: Readonly<Record<string, (tab: Tab, params: unknown) => void>> = {
  'Runtime.consoleAPICalled': (tab, params) => {
    const call = consoleCall.safeParse(params);
    if (call.success)
      keep(tab.console, `[${call.data.type}] ${call.data.args.map(argText).join(' ')}`);
  },
  'Runtime.exceptionThrown': (tab, params) => {
    const error = thrown.safeParse(params);
    if (!error.success) return;
    const { text, exception } = error.data.exceptionDetails;
    keep(tab.console, `[error] ${exception?.description ?? text}`);
  },
  'Log.entryAdded': (tab, params) => {
    const entry = logEntry.safeParse(params);
    if (entry.success) keep(tab.console, `[${entry.data.entry.level}] ${entry.data.entry.text}`);
  },
  'Network.requestWillBeSent': (tab, params) => {
    const sent = requestSent.safeParse(params);
    if (!sent.success) return;
    const { requestId, request } = sent.data;
    keep(tab.network, { id: requestId, line: `${request.method} ${request.url}` });
  },
  'Network.responseReceived': (tab, params) => {
    const came = responseCame.safeParse(params);
    const request = came.success ? requestOf(tab, came.data.requestId) : undefined;
    if (request && came.success) request.status = came.data.response.status;
  },
  'Network.loadingFailed': (tab, params) => {
    const failed = loadFailed.safeParse(params);
    const request = failed.success ? requestOf(tab, failed.data.requestId) : undefined;
    if (request && failed.success) request.failed = failed.data.errorText;
  },
  'Page.frameNavigated': (tab, params) => {
    const frame = navigated.safeParse(params);
    if (frame.success && frame.data.frame.parentId === undefined)
      keep(tab.console, `--- navegou para ${frame.data.frame.url} ---`);
  },
};

/** O texto de um argumento do console. */
function argText(arg: z.infer<typeof consoleCall>['args'][number]): string {
  if (typeof arg.value === 'string') return arg.value;
  if (arg.value !== undefined) return JSON.stringify(arg.value);
  return arg.description ?? arg.unserializableValue ?? '';
}

/** Guarda no fim da lista, sem passar do limite. */
function keep<T>(list: T[], item: T): void {
  list.push(item);
  if (list.length > KEEP) list.splice(0, list.length - KEEP);
}

/** O motivo de algo que quebrou. */
function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Um erro que não importa (a página já mostra o que houve). */
function ignore(): void {}

/** De quem é uma aba, para quem pergunta. */
function whoseOf(owner: TabOwner | null, asking: TabOwner): string {
  if (owner === null) return 'da pessoa';
  return owner.chat === asking.chat ? 'desta conversa' : `de "${owner.title}"`;
}

/** Uma resposta só de texto. */
function said(text: string): BrowserReply {
  return { text };
}

/**
 * O navegador embutido sobre páginas do Electron: abas que a pessoa usa na janela do navegador (a
 * aba que a janela pede, a à mostra no contexto dela, vai para a área da janela no app; as outras,
 * a ativa também quando é outra, ficam escondidas, do mesmo tamanho)
 * e que os agentes pilotam pelo protocolo do Chromium, com mouse e teclado de verdade. Cada chat usa
 * a aba dele (a última que usou, ou uma nova); uma aba guarda o console e a rede desde que abriu.
 */
export class WebContentsAdapter extends BrowserProvider {
  private readonly tabs: Tab[] = [];
  private active: TabId | null = null;
  private bounds: Bounds | null = null;
  /** A aba que a área mostra (a à mostra no contexto da janela do navegador), não a ativa. */
  private placed: TabId | null = null;
  private next = 1;
  private uses = 0;
  private driven = 0;
  private readonly listeners: (() => void)[] = [];

  constructor(private readonly source: PageSource) {
    super();
  }

  override watch(listener: () => void): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  /** Avisa quem ouve que as abas mudaram, e devolve como elas ficaram. */
  private changed(): Result<BrowserState, AppError> {
    this.listeners.forEach((listener) => listener());
    return this.state();
  }

  override state(): Result<BrowserState, AppError> {
    return ok({
      tabs: this.tabs.map(({ id, page, owner }) => ({
        id,
        url: page.url(),
        title: page.title(),
        loading: page.loading(),
        back: page.canGoBack(),
        forward: page.canGoForward(),
        owner,
      })),
      active: this.active,
      driven: this.driven,
    });
  }

  override open(url?: string): Result<BrowserState, AppError> {
    const tab = this.create(null);
    if (url !== undefined) this.load(tab, addressOf(url)).catch(ignore);
    this.activate(tab, false);
    return this.changed();
  }

  override select(tab: TabId): Result<BrowserState, AppError> {
    const found = this.find(tab);
    if (!found) return this.missing(tab);
    this.activate(found, false);
    return this.changed();
  }

  override close(tab: TabId): Result<BrowserState, AppError> {
    const found = this.find(tab);
    if (!found) return this.missing(tab);
    this.remove(found);
    return this.changed();
  }

  override go(tab: TabId, to: Destination): Result<BrowserState, AppError> {
    const found = this.find(tab);
    if (!found) return this.missing(tab);
    this.step(found, to).catch(ignore);
    return this.changed();
  }

  override place(bounds: Bounds | null, tab: TabId | null): Result<BrowserState, AppError> {
    this.bounds = bounds !== null && bounds.width > 0 && bounds.height > 0 ? bounds : null;
    this.placed = tab;
    this.layout();
    return this.changed();
  }

  override async perform(command: BrowserCommand): Promise<Result<BrowserReply, AppError>> {
    try {
      return ok(await this.act(command));
    } catch (error) {
      return ok(said(`O navegador não conseguiu: ${reason(error)}`));
    } finally {
      this.changed();
    }
  }

  private act(command: BrowserCommand): Promise<BrowserReply> {
    const { action, owner } = command;
    if (action.kind === 'tabs') return Promise.resolve(said(this.listing(owner)));
    if (action.kind === 'open') return this.openFor(owner, action.url);
    const tab = this.target(command);
    if (!tab)
      return Promise.resolve(
        said(command.tab ? `A aba ${command.tab} não existe.` : 'Esta conversa não tem aba.'),
      );
    tab.used = ++this.uses;
    if (tab.owner?.chat === owner.chat) tab.owner = owner;
    if (action.kind === 'select') {
      this.activate(tab, true);
      return Promise.resolve(said(`A aba ${tab.id} está à mostra: ${this.headline(tab)}`));
    }
    if (action.kind === 'close') {
      this.remove(tab);
      return Promise.resolve(said(`A aba ${tab.id} foi fechada.`));
    }
    return this.drive(tab, action);
  }

  /** As ações numa página: navegar, ler, capturar e esperar, ou mexer nela (mouse e teclado). */
  private drive(tab: Tab, action: BrowserAction): Promise<BrowserReply> {
    if (action.kind === 'navigate') return this.navigate(tab, action.to);
    if (action.kind === 'read') return this.read(tab, action.find, action.max);
    if (action.kind === 'screenshot') return this.screenshot(tab);
    if (action.kind === 'evaluate') return this.evaluate(tab, action.script);
    if (action.kind === 'logs') return Promise.resolve(said(this.logs(tab, action)));
    if (action.kind === 'wait') return this.wait(tab, action.text, action.seconds);
    this.activate(tab, true);
    return this.touch(tab, action);
  }

  private touch(tab: Tab, action: BrowserAction): Promise<BrowserReply> {
    if (action.kind === 'click') return this.click(tab, action);
    if (action.kind === 'type') return this.type(tab, action);
    if (action.kind === 'press') return this.press(tab, action.key);
    if (action.kind === 'scroll') return this.scroll(tab, action);
    return Promise.resolve(said('O navegador não conhece esse pedido.'));
  }

  /** A aba do pedido: a que ele diz, ou a última do chat (uma nova, se ele não tem). */
  private target(command: BrowserCommand): Tab | undefined {
    if (command.tab !== undefined) return this.find(command.tab);
    const own = this.tabs
      .filter((tab) => tab.owner?.chat === command.owner.chat)
      .toSorted((a, b) => b.used - a.used)[0];
    if (own || command.action.kind === 'select' || command.action.kind === 'close') return own;
    return this.create(command.owner);
  }

  private async openFor(owner: TabOwner, url: string | undefined): Promise<BrowserReply> {
    const tab = this.create(owner);
    tab.used = ++this.uses;
    this.activate(tab, true);
    if (url === undefined) return said(`Aba ${tab.id} aberta, em branco.`);
    const loaded = await this.visit(tab, url);
    return said(`Aba ${tab.id} aberta. ${loaded}`);
  }

  private async navigate(tab: Tab, to: Destination): Promise<BrowserReply> {
    this.activate(tab, true);
    if (to === 'back' || to === 'forward' || to === 'reload' || to === 'stop') {
      await this.step(tab, to);
      await this.settle(tab);
      return said(this.headline(tab));
    }
    return said(await this.visit(tab, to));
  }

  /** Leva a aba a um endereço e espera: o que carregou, ou por que não. */
  private async visit(tab: Tab, typed: string): Promise<string> {
    const url = addressOf(typed);
    if (!SCHEMES.test(url)) return `O navegador não abre ${url}: só http, https, file e about.`;
    const loaded = await Promise.race([
      this.load(tab, url).then(() => 'loaded'),
      this.pause(LOAD_MS).then(() => 'timeout'),
    ]).catch((error: unknown) => reason(error));
    if (loaded === 'timeout') return `Ainda carregando depois de 30s: ${this.headline(tab)}`;
    if (loaded !== 'loaded') return `Não carregou ${url}: ${loaded}`;
    // O fim do carregamento chega um instante antes de a página dizer que parou.
    for (let waited = 0; tab.page.loading() && waited < 2_000; waited += 100) await this.pause(100);
    return `Carregou: ${this.headline(tab)}`;
  }

  /** Carrega, sem contar como erro a troca por outra navegação (um redirecionamento). */
  private async load(tab: Tab, url: string): Promise<void> {
    try {
      await tab.page.load(url);
    } catch (error) {
      if (!/ERR_ABORTED/.test(reason(error))) throw error;
    }
  }

  private step(tab: Tab, to: Destination): Promise<void> {
    const moves: Readonly<Record<string, () => void>> = {
      back: () => tab.page.back(),
      forward: () => tab.page.forward(),
      reload: () => tab.page.reload(),
      stop: () => tab.page.stop(),
    };
    const move = moves[to];
    if (!move) return this.load(tab, addressOf(to));
    move();
    return Promise.resolve();
  }

  private async read(tab: Tab, find?: string, max = 30_000): Promise<BrowserReply> {
    const page = readSchema.parse(await this.run(tab, READ, { find, max }));
    const elements = page.elements.length > 0 ? page.elements : ['(nenhum)'];
    const text = page.text.trim() === '' ? '(vazio)' : page.text.trim();
    return said(
      [
        `Página: ${page.title || '(sem título)'}`,
        `Endereço: ${page.url}`,
        `Elementos${find ? ` com "${find}"` : ''} (${String(page.elements.length)}; as referências valem até a próxima leitura):`,
        ...elements,
        find ? `Linhas com "${find}":` : 'Texto:',
        text + (page.cut ? '\n(o texto continua; peça um find para achar o resto)' : ''),
      ].join('\n'),
    );
  }

  private async screenshot(tab: Tab): Promise<BrowserReply> {
    const image = await tab.page.capture();
    return { text: `Captura da aba ${tab.id}: ${this.headline(tab)}`, image };
  }

  private async click(tab: Tab, action: Extract<BrowserAction, { kind: 'click' }>) {
    const at = await this.aim(tab, action);
    if (at === undefined) return said('Diga a referência do elemento, ou x e y.');
    if (at === null) return said(`O elemento ${action.ref ?? ''} sumiu: leia a página de novo.`);
    const before = this.tabs.length;
    await tab.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
    const clicks = action.double ? [1, 2] : [1];
    for (const clickCount of clicks) {
      const press = { ...at, button: 'left', clickCount };
      await tab.page.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        buttons: 1,
        ...press,
      });
      await tab.page.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        buttons: 0,
        ...press,
      });
    }
    await this.settle(tab);
    const opened = this.tabs.length > before ? ` Abriu a aba ${this.tabs.at(-1)?.id ?? ''}.` : '';
    const what = action.ref ?? `(${String(at.x)}, ${String(at.y)})`;
    return said(`Clicou em ${what}.${opened} Agora: ${this.headline(tab)}`);
  }

  /** Onde clicar: o centro do elemento (`null`, se sumiu) ou o ponto dado (`undefined`, sem nenhum). */
  private async aim(tab: Tab, action: Extract<BrowserAction, { kind: 'click' }>) {
    if (action.ref) return pointSchema.parse(await this.run(tab, POINT, action.ref));
    return action.x === undefined || action.y === undefined
      ? undefined
      : { x: action.x, y: action.y };
  }

  private async type(tab: Tab, action: Extract<BrowserAction, { kind: 'type' }>) {
    if (!(await this.focus(tab, action)))
      return said(`O elemento ${action.ref ?? ''} sumiu: leia a página de novo.`);
    // Sem campo, apagar é selecionar tudo onde o foco está (o texto digitado substitui).
    if (!action.ref && action.clear) await this.stroke(tab, keystrokeOf('ctrl+a'));
    if (action.text !== '') await tab.page.send('Input.insertText', { text: action.text });
    if (action.text === '' && action.clear) await this.stroke(tab, keystrokeOf('Backspace'));
    if (action.submit) await this.stroke(tab, keystrokeOf('Enter'));
    await this.settle(tab);
    return said(`Digitou ${String(action.text.length)} caractere(s). Agora: ${this.headline(tab)}`);
  }

  /** Põe o foco no campo do pedido, se ele diz um: se o campo ainda existe. */
  private async focus(tab: Tab, action: Extract<BrowserAction, { kind: 'type' }>) {
    if (!action.ref) return true;
    const clear = action.clear ?? false;
    return (await this.run(tab, FOCUS, { ref: action.ref, clear })) === true;
  }

  private async press(tab: Tab, key: string): Promise<BrowserReply> {
    const stroke = keystrokeOf(key);
    if (!stroke) return said(`O navegador não conhece a tecla ${key}.`);
    await this.stroke(tab, stroke);
    await this.settle(tab);
    return said(`Apertou ${key}. Agora: ${this.headline(tab)}`);
  }

  /** Aperta e solta uma tecla (com o texto que ela escreve, se escreve). */
  private async stroke(tab: Tab, stroke: Keystroke | undefined): Promise<void> {
    if (!stroke) return;
    const { key, code, keyCode, modifiers, text } = stroke;
    const base = { key, code, modifiers, windowsVirtualKeyCode: keyCode };
    const down = text === undefined ? { type: 'rawKeyDown' } : { type: 'keyDown', text };
    await tab.page.send('Input.dispatchKeyEvent', { ...base, ...down });
    await tab.page.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  }

  private async scroll(tab: Tab, action: Extract<BrowserAction, { kind: 'scroll' }>) {
    if (action.ref) {
      const at = pointSchema.parse(await this.run(tab, POINT, action.ref));
      if (at === null) return said(`O elemento ${action.ref} sumiu: leia a página de novo.`);
      return said(`O elemento ${action.ref} está à vista.`);
    }
    const before = viewportSchema.parse(await this.run(tab, VIEWPORT, null));
    const delta = (action.amount ?? 3) * 100;
    const vertical = action.direction === 'up' || action.direction === 'down';
    const sign = action.direction === 'up' || action.direction === 'left' ? -1 : 1;
    await tab.page.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: Math.round(before.width / 2),
      y: Math.round(before.height / 2),
      deltaX: vertical ? 0 : sign * delta,
      deltaY: vertical ? sign * delta : 0,
    });
    await this.pause(300);
    const after = viewportSchema.parse(await this.run(tab, VIEWPORT, null));
    return said(
      `Rolou para ${action.direction}: a página está em ${String(after.y)} de ${String(after.max)} pixels de altura.`,
    );
  }

  private async evaluate(tab: Tab, script: string): Promise<BrowserReply> {
    const answer = evaluated.parse(
      await tab.page.send('Runtime.evaluate', {
        expression: script,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
        replMode: true,
      }),
    );
    const error = answer.exceptionDetails;
    if (error) return said(`Erro: ${error.exception?.description ?? error.text}`);
    const { value, description } = answer.result;
    const text =
      value === undefined ? (description ?? 'undefined') : JSON.stringify(value, null, 2);
    return said(text.length > VALUE ? `${text.slice(0, VALUE)}\n(cortado)` : text);
  }

  private logs(tab: Tab, action: Extract<BrowserAction, { kind: 'logs' }>): string {
    const lines =
      action.source === 'console'
        ? tab.console.filter((line) => !action.errors || /^\[(?:error|assert)\]/.test(line))
        : tab.network
            .filter(
              (item) => !action.errors || item.failed !== undefined || (item.status ?? 0) >= 400,
            )
            .map(({ line, status, failed }) => `${line} ${failed ?? String(status ?? '…')}`);
    const filtered = action.filter
      ? lines.filter((line) => line.includes(action.filter ?? ''))
      : lines;
    if (filtered.length === 0)
      return `Nada no ${action.source === 'console' ? 'console' : 'registro de rede'}.`;
    const shown = filtered.slice(-SHOWN);
    const cut =
      filtered.length > SHOWN
        ? `(as últimas ${String(SHOWN)} de ${String(filtered.length)})\n`
        : '';
    return cut + shown.join('\n');
  }

  private async wait(tab: Tab, text?: string, seconds?: number): Promise<BrowserReply> {
    if (text === undefined) {
      await this.pause((seconds ?? 1) * 1000);
      return said(`Esperou ${String(seconds ?? 1)}s. Agora: ${this.headline(tab)}`);
    }
    const tries = Math.max(1, Math.ceil(((seconds ?? 30) * 1000) / 500));
    for (let attempt = 0; attempt < tries; attempt += 1) {
      if ((await this.run(tab, HAS_TEXT, text)) === true) return said(`"${text}" apareceu.`);
      await this.pause(500);
    }
    return said(
      `"${text}" não apareceu em ${String(seconds ?? 30)}s. Agora: ${this.headline(tab)}`,
    );
  }

  /** Roda um dos scripts do adapter na página: o valor que ele dá. */
  private async run(tab: Tab, script: string, arg: unknown): Promise<unknown> {
    const answer = evaluated.parse(
      await tab.page.send('Runtime.evaluate', {
        expression: `(${script})(${JSON.stringify(arg)})`,
        awaitPromise: true,
        returnByValue: true,
      }),
    );
    const error = answer.exceptionDetails;
    if (error) throw new Error(error.exception?.description ?? error.text);
    return answer.result.value;
  }

  /** Dá tempo ao que o gesto provocou (uma navegação, uma renderização) e espera carregar. */
  private async settle(tab: Tab): Promise<void> {
    await this.pause(250);
    for (let waited = 0; tab.page.loading() && waited < 10_000; waited += 100)
      await this.pause(100);
  }

  private pause(ms: number): Promise<void> {
    if (this.source.sleep) return this.source.sleep(ms);
    return new Promise((done) => {
      setTimeout(done, ms);
    });
  }

  private create(owner: TabOwner | null): Tab {
    const id = `b${String(this.next++)}`;
    const page = this.source.create({
      protocol: (method, params) => this.record(id, method, params),
      popup: (url) => this.popup(id, url),
      changed: () => void this.changed(),
    });
    const tab: Tab = { id, owner, page, console: [], network: [], used: 0 };
    this.tabs.push(tab);
    for (const domain of ['Runtime', 'Log', 'Network', 'Page'])
      page.send(`${domain}.enable`).catch(ignore);
    this.layout();
    return tab;
  }

  /** Uma janela nova pedida pela página abre numa aba do mesmo dono, à mostra. */
  private popup(from: TabId, url: string): void {
    const opener = this.find(from);
    const tab = this.create(opener?.owner ?? null);
    tab.used = ++this.uses;
    this.load(tab, url).catch(ignore);
    this.activate(tab, tab.owner !== null);
  }

  /** Guarda o que a página registrou: o console, a rede e as navegações. */
  private record(id: TabId, method: string, params: unknown): void {
    const tab = this.find(id);
    const recorder = RECORDERS[method];
    if (tab && recorder) recorder(tab, params);
  }

  /** Põe a aba à mostra; um agente que mexe nela conta (a interface abre a janela do navegador). */
  private activate(tab: Tab, byAgent: boolean): void {
    this.active = tab.id;
    if (byAgent) this.driven += 1;
    this.layout();
  }

  private remove(tab: Tab): void {
    this.tabs.splice(this.tabs.indexOf(tab), 1);
    tab.page.destroy();
    if (this.active === tab.id) this.active = this.tabs.at(-1)?.id ?? null;
    this.layout();
  }

  /**
   * A aba dada à área vai para a janela do navegador; as outras (a ativa também, se é outra) ficam
   * escondidas, do mesmo tamanho.
   */
  private layout(): void {
    const area = this.bounds ?? PARKED;
    for (const tab of this.tabs)
      tab.page.show(area, this.bounds !== null && tab.id === this.placed);
  }

  private find(tab: TabId): Tab | undefined {
    return this.tabs.find((item) => item.id === tab);
  }

  private missing(tab: TabId): Result<BrowserState, AppError> {
    return fail({ code: 'no-tab', message: `A aba ${tab} não existe.` });
  }

  /** O endereço e o título da aba (e se ainda carrega). */
  private headline(tab: Tab): string {
    const title = tab.page.title();
    const loading = tab.page.loading() ? ' (carregando)' : '';
    return `${tab.page.url() || 'about:blank'}${title ? ` — ${title}` : ''}${loading}`;
  }

  private listing(owner: TabOwner): string {
    if (this.tabs.length === 0)
      return 'Nenhuma aba aberta: browser_navigate abre a desta conversa.';
    const lines = this.tabs.map((tab) => {
      const mark = tab.id === this.active ? '*' : ' ';
      return `${mark} ${tab.id} [${whoseOf(tab.owner, owner)}] ${this.headline(tab)}`;
    });
    return [`Abas (${String(this.tabs.length)}; * à mostra):`, ...lines].join('\n');
  }
}
