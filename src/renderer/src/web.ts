import { verboContracts, verboEvents } from '../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../shared/contracts/host.contract';
import { bridgeOf, type Invoke, type Subscribe } from '../../shared/kernel/bridge';
import { Bus } from '../../shared/kernel/bus';
import { eventReader } from '../../shared/kernel/events';
import { WireClient } from '../../shared/kernel/wire-client';

/**
 * A ponte do modo web do renderer (`pnpm dev:web`): o que o preload faz na janela do Electron, numa
 * página aberta num navegador comum. `window.verbo` é a mesma ponte dos contratos, mas as chamadas e
 * os eventos passam pelo gateway do servidor de desenvolvimento (um WebSocket na mesma origem, com o
 * token que ele pôs na página), que atende o que é do processo principal e repassa o resto ao
 * servidor do Verbo. Roda antes do `main.tsx`: a página carrega este módulo primeiro.
 *
 * Junto com a ponte, o instrumento de desempenho (docs/desempenho.md), que só existe neste modo: os
 * commits do React, as long tasks, as chamadas da ponte, os eventos recebidos e a duração dos eventos
 * de entrada, lidos e zerados pela propriedade global `__verboPerf`; e o que está vivo agora (as
 * assinaturas da ponte, os timers pendentes e os observers ativos), que o `reset()` não zera.
 */

/** A propriedade global com as leituras do instrumento: `read()` e `reset()`. */
const PROBE = '__verboPerf';

/** Onde o React procura o hook do DevTools ao carregar (o Fast Refresh também o usa). */
const HOOK = '__REACT_DEVTOOLS_GLOBAL_HOOK__';

/** Os fibers que são componentes de função: o de função, o `forwardRef` e o `memo` simples. */
const FUNCTION_TAGS = new Set([0, 11, 15]);

/** O bit que o React liga no fiber cuja função rodou neste render (o mesmo que o DevTools lê). */
const PERFORMED_WORK = 1;

/** Abaixo disto, o Event Timing não registra um evento de entrada. */
const EVENT_THRESHOLD = 16;

/** O pedaço de um fiber do React que o instrumento lê. */
interface Fiber {
  readonly tag: number;
  readonly type: unknown;
  readonly flags: number;
  readonly child: Fiber | null;
  readonly sibling: Fiber | null;
  readonly alternate: Fiber | null;
}

/** A raiz que o React entrega ao hook a cada commit. */
interface FiberRoot {
  readonly current: Fiber;
}

/**
 * Um commit do React: o instante, quantos componentes de função renderam, as raízes (os que renderam
 * sem um ancestral que rendeu, pelo nome) e o quadro seguinte.
 */
interface Commit {
  readonly at: number;
  readonly components: number;
  readonly roots: readonly string[];
  frame: number | null;
}

/**
 * Quantas vezes um componente montou e atualizou, pelo nome, e quantas das atualizações foram de um
 * que já estava montado antes do último `reset()` (o que já estava na tela e rendeu de novo).
 */
interface Renders {
  mounts: number;
  updates: number;
  beforeReset: number;
}

/** Os observers do navegador que o instrumento acompanha: os criados com `observe`, sem `disconnect`. */
const OBSERVERS = {
  ResizeObserver: ResizeObserver.prototype,
  IntersectionObserver: IntersectionObserver.prototype,
  MutationObserver: MutationObserver.prototype,
};

/** Um intervalo medido pelo navegador: uma long task ou um evento de entrada. */
interface Span {
  readonly name: string;
  readonly start: number;
  readonly duration: number;
  readonly interaction: number;
}

/** O estado do instrumento: um objeto só, zerado por `reset()`. */
const probe = {
  since: 0,
  commits: new Array<Commit>(),
  unframed: new Array<Commit>(),
  renders: new Map<string, Renders>(),
  longTasks: new Array<Span>(),
  inputs: new Array<Span>(),
  calls: new Map<string, number>(),
  events: new Map<string, number>(),
  lcp: 0,
  /** Quando cada componente montou (o fiber dele): as atualizações de quem montou antes do `reset()`. */
  births: new WeakMap<Fiber, number>(),
  /** As assinaturas da ponte abertas agora, pelo canal. */
  subscriptions: new Map<string, number>(),
  /** Os `setInterval` ativos e os `setTimeout` ainda não disparados nem cancelados, pelo id. */
  intervals: new Set<number>(),
  timeouts: new Set<number>(),
  /** Os observers com `observe` e sem `disconnect` ainda vivos, pelo tipo; e quais são. */
  observers: new Map<string, number>(),
  observing: new WeakSet<object>(),
};

function tally(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function untally(counts: Map<string, number>, key: string): void {
  const left = (counts.get(key) ?? 0) - 1;
  if (left > 0) counts.set(key, left);
  else counts.delete(key);
}

/** Quando o componente montou: o fiber e o par dele (o de antes) dividem o mesmo instante. */
function bornAt(fiber: Fiber): number {
  const born =
    probe.births.get(fiber) ??
    (fiber.alternate === null ? undefined : probe.births.get(fiber.alternate)) ??
    0;
  probe.births.set(fiber, born);
  return born;
}

/** O nome de um componente: o `displayName` (o de um `forwardRef` também) ou o nome da função. */
function nameOf(type: unknown): string {
  if ((typeof type !== 'object' && typeof type !== 'function') || type === null) return '?';
  if ('displayName' in type && typeof type.displayName === 'string') return type.displayName;
  const named: unknown = 'render' in type ? type.render : type;
  return typeof named === 'function' && named.name !== '' ? named.name : '?';
}

/** Conta o fiber, se é um componente de função que rendeu neste commit; devolve o nome dele. */
function counted(fiber: Fiber, mounted: boolean): string | null {
  if (!FUNCTION_TAGS.has(fiber.tag)) return null;
  if (!mounted && (fiber.flags & PERFORMED_WORK) === 0) return null;
  const name = nameOf(fiber.type);
  const renders = probe.renders.get(name) ?? { mounts: 0, updates: 0, beforeReset: 0 };
  if (mounted) {
    renders.mounts += 1;
    probe.births.set(fiber, performance.now());
  } else {
    renders.updates += 1;
    if (bornAt(fiber) < probe.since) renders.beforeReset += 1;
  }
  probe.renders.set(name, renders);
  return name;
}

function childrenOf(fiber: Fiber): Fiber[] {
  const children: Fiber[] = [];
  for (let child = fiber.child; child !== null; child = child.sibling) children.push(child);
  return children;
}

/** Um fiber a visitar: se a subárvore está montando e se um ancestral já rendeu neste commit. */
interface Visit {
  readonly fiber: Fiber;
  readonly mounted: boolean;
  readonly inside: boolean;
}

/**
 * Os componentes de função que renderam neste commit, como o DevTools os acha: um fiber sem o par de
 * antes montou (e a subárvore inteira com ele); um com o par atualizou se a função rodou, e os filhos
 * só mudaram se o ponteiro do primeiro filho mudou. O commit é contado uma vez, então a dupla
 * invocação do StrictMode não entra. As raízes são os que renderam sem um ancestral que rendeu: de
 * onde a atualização partiu.
 */
function renderedIn(root: Fiber): Pick<Commit, 'components' | 'roots'> {
  const visit = (fiber: Fiber, parent: Omit<Visit, 'fiber'>): Visit => ({
    fiber,
    mounted: parent.mounted || fiber.alternate === null,
    inside: parent.inside,
  });
  const pending = childrenOf(root).map((fiber) => visit(fiber, { mounted: false, inside: false }));
  const roots = new Set<string>();
  let components = 0;
  for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
    const { fiber, mounted, inside } = item;
    const name = counted(fiber, mounted);
    if (name !== null) components += 1;
    if (name !== null && !inside) roots.add(name);
    if (mounted || fiber.child !== fiber.alternate?.child)
      pending.push(
        ...childrenOf(fiber).map((child) =>
          visit(child, { mounted, inside: inside || name !== null }),
        ),
      );
  }
  return { components, roots: [...roots] };
}

/** O quadro seguinte aos commits que ainda não tinham um: o primeiro `requestAnimationFrame` depois. */
function frameAfter(commit: Commit): void {
  probe.unframed.push(commit);
  if (probe.unframed.length > 1) return;
  window.requestAnimationFrame(() => {
    const frame = performance.now();
    probe.unframed.splice(0).forEach((pending) => {
      pending.frame = frame;
    });
  });
}

function committed(root: FiberRoot): void {
  const commit: Commit = { at: performance.now(), ...renderedIn(root.current), frame: null };
  probe.commits.push(commit);
  frameAfter(commit);
}

/**
 * Liga o instrumento ao hook do DevTools. No `dev:web`, o Fast Refresh já instalou um (o preâmbulo do
 * `@vitejs/plugin-react` roda antes): o instrumento só encadeia o `onCommitFiberRoot` dele, sem
 * substituí-lo. No build do preview, não há hook: este cria um mínimo, antes do `react-dom` carregar
 * (este módulo roda antes do `main.tsx`, e o build garante a ordem).
 */
function hookReact(): void {
  const existing: unknown = Reflect.get(window, HOOK);
  if (typeof existing === 'object' && existing !== null) {
    const previous: unknown = Reflect.get(existing, 'onCommitFiberRoot');
    Reflect.set(existing, 'onCommitFiberRoot', (...args: [number, FiberRoot, ...unknown[]]) => {
      committed(args[1]);
      if (typeof previous === 'function') Reflect.apply(previous, existing, args);
    });
    return;
  }
  Object.defineProperty(window, HOOK, {
    configurable: true,
    value: {
      renderers: new Map(),
      supportsFiber: true,
      inject: () => 1,
      checkDCE: () => true,
      onCommitFiberRoot: (_id: number, root: FiberRoot) => committed(root),
      onCommitFiberUnmount: () => true,
    },
  });
}

function spanOf(entry: PerformanceEntry): Span {
  const interaction = 'interactionId' in entry ? Number(entry.interactionId) : 0;
  return { name: entry.name, start: entry.startTime, duration: entry.duration, interaction };
}

/** O que observar: o tipo de entrada e, nos eventos, a duração mínima (o Event Timing a aceita). */
interface Watch {
  readonly type: string;
  readonly durationThreshold?: number;
}

/** Observa um tipo de entrada do navegador desde o início da página, se ele existe aqui. */
function observe(watch: Watch, seen: (entry: PerformanceEntry) => void): void {
  if (!PerformanceObserver.supportedEntryTypes.includes(watch.type)) return;
  const options = { ...watch, buffered: true };
  new PerformanceObserver((list) => list.getEntries().forEach(seen)).observe(options);
}

function observeBrowser(): void {
  observe({ type: 'longtask' }, (entry) => probe.longTasks.push(spanOf(entry)));
  observe({ type: 'event', durationThreshold: EVENT_THRESHOLD }, (entry) =>
    probe.inputs.push(spanOf(entry)),
  );
  observe({ type: 'largest-contentful-paint' }, (entry) => {
    probe.lcp = entry.startTime;
  });
}

/** O timer saiu: disparou (o `setTimeout`) ou foi cancelado (qualquer um dos dois, pelo id). */
function cleared(id: number | undefined): void {
  if (id === undefined) return;
  probe.timeouts.delete(id);
  probe.intervals.delete(id);
}

/**
 * Envolve os timers globais antes de o app carregar: cada `setInterval` fica contado até ser
 * cancelado, e cada `setTimeout` até disparar ou ser cancelado. O resto segue igual ao do navegador.
 */
function watchTimers(): void {
  const native = {
    setTimeout: window.setTimeout,
    setInterval: window.setInterval,
    clearTimeout: window.clearTimeout,
    clearInterval: window.clearInterval,
  };
  Reflect.set(window, 'setTimeout', (handler: TimerHandler, ms?: number, ...args: unknown[]) => {
    if (typeof handler !== 'function')
      return Reflect.apply(native.setTimeout, window, [handler, ms]);
    const id: number = Reflect.apply(native.setTimeout, window, [
      (...given: unknown[]) => {
        probe.timeouts.delete(id);
        Reflect.apply(handler, window, given);
      },
      ms,
      ...args,
    ]);
    probe.timeouts.add(id);
    return id;
  });
  Reflect.set(window, 'setInterval', (...args: unknown[]) => {
    const id: number = Reflect.apply(native.setInterval, window, args);
    probe.intervals.add(id);
    return id;
  });
  Reflect.set(window, 'clearTimeout', (id?: number) => {
    cleared(id);
    Reflect.apply(native.clearTimeout, window, [id]);
  });
  Reflect.set(window, 'clearInterval', (id?: number) => {
    cleared(id);
    Reflect.apply(native.clearInterval, window, [id]);
  });
}

/**
 * Envolve o `observe` e o `disconnect` de cada observer: o primeiro `observe` o conta, o `disconnect`
 * o tira. Um observer que a coleta de lixo levou sem `disconnect` (o alvo saiu da página) também sai:
 * conta o que está vivo agora.
 */
function watchObservers(): void {
  const collected = new FinalizationRegistry<string>((kind) => untally(probe.observers, kind));
  Object.entries(OBSERVERS).forEach(([kind, prototype]) => {
    const observing: unknown = Reflect.get(prototype, 'observe');
    const disconnect: unknown = Reflect.get(prototype, 'disconnect');
    if (typeof observing !== 'function' || typeof disconnect !== 'function') return;
    Reflect.set(prototype, 'observe', function watched(this: object, ...args: unknown[]): unknown {
      if (!probe.observing.has(this)) {
        probe.observing.add(this);
        tally(probe.observers, kind);
        collected.register(this, kind, this);
      }
      return Reflect.apply(observing, this, args);
    });
    Reflect.set(prototype, 'disconnect', function unwatched(this: object): unknown {
      if (probe.observing.delete(this)) {
        untally(probe.observers, kind);
        collected.unregister(this);
      }
      return Reflect.apply(disconnect, this, []);
    });
  });
}

/** Cada assinatura da ponte, contada pelo canal enquanto está aberta (sair duas vezes conta uma). */
function watchedSubscribe(subscribe: Subscribe): Subscribe {
  return (channel, listener) => {
    tally(probe.subscriptions, channel);
    const leave = subscribe(channel, listener);
    const open = { now: true };
    return () => {
      if (open.now) untally(probe.subscriptions, channel);
      open.now = false;
      leave();
    };
  };
}

/** As leituras desde o último `reset()` (ou desde o início da página), em JSON. */
function readings(): Record<string, unknown> {
  const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null;
  return {
    since: probe.since,
    now: performance.now(),
    paint: { fcp, lcp: probe.lcp === 0 ? null : probe.lcp },
    commits: probe.commits.map((commit) => ({ ...commit })),
    renders: Object.fromEntries(probe.renders),
    longTasks: probe.longTasks.filter((task) => task.start + task.duration >= probe.since),
    inputs: probe.inputs.filter((input) => input.start >= probe.since),
    calls: Object.fromEntries(probe.calls),
    events: Object.fromEntries(probe.events),
    liveSubscriptions: Object.fromEntries(probe.subscriptions),
    pendingTimers: { intervals: probe.intervals.size, timeouts: probe.timeouts.size },
    liveObservers: Object.fromEntries(probe.observers),
  };
}

function reset(): void {
  probe.since = performance.now();
  probe.commits.splice(0);
  probe.renders.clear();
  probe.calls.clear();
  probe.events.clear();
}

hookReact();
observeBrowser();
watchTimers();
watchObservers();
Object.defineProperty(window, PROBE, { value: { read: readings, reset } });

const token = document.querySelector('meta[name="verbo-gateway"]')?.getAttribute('content') ?? '';
const gateway = new URL('/__verbo', window.location.href);
gateway.protocol = gateway.protocol === 'https:' ? 'wss:' : 'ws:';
gateway.searchParams.set('token', token);

/** Quem lê os eventos pelo catálogo: um canal fora dele, ou dados que não valem, nunca chegam. */
const read = eventReader(verboEvents);
const bus = new Bus();

const client = new WireClient({
  dial: (signals) => {
    const socket = new WebSocket(gateway);
    socket.addEventListener('open', () => signals.opened());
    socket.addEventListener('message', (message: MessageEvent<unknown>) => {
      if (typeof message.data === 'string') signals.received(message.data);
    });
    socket.addEventListener('close', () => signals.closed());
    return { send: (text) => socket.send(text) };
  },
  later: (task, ms) => void window.setTimeout(task, ms),
  event: (channel, data) => {
    tally(probe.events, channel);
    const received = read(channel, data);
    if (received) bus.emit(channel, received.data);
  },
  // O gateway voltou (o servidor de desenvolvimento subiu de novo): o que mudou nesse meio tempo
  // quem mostra relê, como quando a conexão do app com o servidor volta.
  restored: () => bus.emit(hostEvents.restored.channel, {}),
});
client.connect();

/** Cada chamada da ponte, contada pelo canal antes de seguir ao gateway. */
const invoke: Invoke = (channel, input) => {
  tally(probe.calls, channel);
  return client.invoke(channel, input);
};

Object.defineProperty(window, 'verbo', {
  value: bridgeOf(verboContracts, invoke, watchedSubscribe(bus.subscribe)),
});
