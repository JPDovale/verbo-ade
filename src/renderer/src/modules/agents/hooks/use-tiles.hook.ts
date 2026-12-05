import { useState } from 'react';

/** De onde vem o que a janela mostra: o projeto (a pasta dele); sem um, a pasta pessoal. */
interface Placed {
  readonly project?: string | undefined;
}

/** O que uma aba mostra. */
export type Context =
  | { readonly kind: 'welcome' }
  | (Placed & { readonly kind: 'agent'; readonly slug: string })
  | (Placed & { readonly kind: 'room'; readonly slug: string })
  | (Placed & { readonly kind: 'new-agent' })
  | (Placed & { readonly kind: 'new-room' })
  /** A galeria dos agentes e das salas de um lugar. */
  | (Placed & { readonly kind: 'gallery' })
  /** Um chat (o slug é o id dele). */
  | (Placed & { readonly kind: 'chat'; readonly slug: string })
  /** O começo de um chat novo. */
  | (Placed & { readonly kind: 'new-chat' })
  /** Um sandbox (o slug é o id dele). */
  | { readonly kind: 'sandbox'; readonly slug: string }
  /** A criação de um sandbox no projeto (o slug é a raiz dele). */
  | { readonly kind: 'new-sandbox'; readonly slug: string }
  /** Os testes do projeto (o slug é a raiz dele). */
  | { readonly kind: 'tests'; readonly slug: string }
  | { readonly kind: 'metrics'; readonly slug: string }
  /** A fila de comandos dos agentes no projeto (o slug é a raiz dele). */
  | { readonly kind: 'commands'; readonly slug: string }
  /** As configurações da pessoa no projeto (o slug é a raiz dele). */
  | { readonly kind: 'mine'; readonly slug: string }
  /** O navegador embutido. */
  | { readonly kind: 'browser' }
  /** A página das automações: os gatilhos de todos os projetos abertos. */
  | { readonly kind: 'automations' };

/**
 * Onde algo arrastado pode ser solto numa janela: num lado (vira uma janela ao lado dela) ou no
 * centro (vira uma aba dela).
 */
export type Drop = 'left' | 'right' | 'top' | 'bottom' | 'center';

/** Uma aba: o que ela mostra. */
export interface Tab {
  readonly id: string;
  readonly context: Context;
}

/** Uma janela: as abas dela e a que está à mostra (o `context` é o dessa). */
export interface Tile {
  readonly id: string;
  readonly context: Context;
  readonly tabs: readonly Tab[];
  readonly active: string;
}

type Columns = readonly (readonly string[])[];

interface Frame {
  /** As abas, da esquerda para a direita. */
  readonly tabs: readonly string[];
  readonly active: string;
}

interface State {
  /** As colunas de janelas, da esquerda para a direita; cada uma, de cima para baixo. */
  readonly columns: Columns;
  readonly frames: Readonly<Record<string, Frame>>;
  /** O que cada aba mostra. */
  readonly contexts: Readonly<Record<string, Context>>;
  /** O número do próximo id (as janelas são `w0`, `w1`…; as abas, `t0`, `t1`…). */
  readonly next: number;
  /** A janela em que a pessoa mexeu por último: as abas novas vão para ela quando não cabe outra. */
  readonly focused?: string | undefined;
  /** A janela maximizada, que ocupa o lugar de todas, se alguma. */
  readonly maximized?: string | undefined;
  /** O peso de cada coluna (o padrão é 1); mudar a disposição volta todos ao padrão. */
  readonly widths?: readonly number[] | undefined;
  /** O peso de cada janela na sua coluna (o padrão é 1). */
  readonly heights?: Readonly<Record<string, number>> | undefined;
  /** A largura do palco das janelas, em pixels (sem ela, ainda não medida, uma janela nova sempre cabe). */
  readonly room?: number | undefined;
  /** A altura do palco, em pixels (sem medir, nenhuma coluna se divide na vertical). */
  readonly tall?: number | undefined;
}

/** O menor pedaço que uma área pode ficar, em fração do espaço. */
const SMALLEST = 0.2;

/**
 * A menor largura em que uma janela ainda se lê bem (um chat, com a caixa de mensagem), em pixels.
 * Abrir algo só divide a tela numa janela nova se todas as colunas couberem com pelo menos isso.
 */
const WINDOW_MIN = 520;

/** A divisa entre duas colunas, em pixels. */
const GUTTER = 8;

/**
 * Quantas colunas a tela divide sozinha, mesmo numa tela muito larga: mais que isso espreme cada
 * janela, e o resto vai para baixo ou vira aba.
 */
const MAX_COLUMNS = 3;

/**
 * A menor altura em que uma janela ainda se lê bem, em pixels: uma coluna só se divide em duas, uma
 * embaixo da outra, se as duas couberem com pelo menos isso.
 */
const ROW_MIN = 420;

/** Quantas janelas uma coluna empilha sozinha, uma embaixo da outra. */
const MAX_ROWS = 2;

const START: State = {
  columns: [['w0']],
  frames: { w0: { tabs: ['t0'], active: 't0' } },
  contexts: { t0: { kind: 'welcome' } },
  next: 1,
};

export interface Tiles {
  /** As colunas de janelas (com uma maximizada, as outras continuam aqui, só não aparecem). */
  readonly columns: readonly (readonly Tile[])[];
  /** Todas as abas abertas, de todas as janelas (as escondidas também). */
  readonly tabs: readonly Tab[];
  readonly maximized: string | undefined;
  /** Maximiza a janela (ela ocupa o lugar de todas) ou a devolve ao lugar dela. */
  readonly toggleMaximize: (id: string) => void;
  /** Troca o que uma aba mostra (as boas-vindas viram a criação; a criação vira o que nasceu). */
  readonly show: (tab: string, context: Context) => void;
  /**
   * Abre algo sem perder o que está aberto: se já está numa aba, ela volta à mostra; senão, no lugar
   * das boas-vindas (ou do rascunho da mesma criação); senão, numa janela nova à direita, se ela
   * couber na tela; senão, numa aba nova da janela em que a pessoa mexeu por último.
   */
  readonly open: (context: Context) => void;
  /** Fecha uma aba; a janela sem abas sai; sem nenhuma janela, voltam as boas-vindas. */
  readonly close: (tab: string) => void;
  /** Põe uma aba à mostra na janela dela. */
  readonly select: (tab: string) => void;
  /** A pessoa mexeu nesta janela: as abas novas vão para ela. */
  readonly focus: (id: string) => void;
  /** Fecha todas as abas cujo conteúdo é dos que saem (um projeto fechado). */
  readonly discard: (gone: (context: Context) => boolean) => void;
  /** Leva uma janela para um lado de outra, ou junta as abas dela às da outra (o centro). */
  readonly move: (id: string, target: string, drop: Drop) => void;
  /** Leva uma aba para outra janela (o centro) ou para uma janela nova num lado dela. */
  readonly moveTab: (tab: string, target: string, drop: Drop) => void;
  /** Se soltar a janela (`window`) ou a aba (`tab`) ali muda algo. */
  readonly accepts: (
    source: { readonly kind: 'window' | 'tab'; readonly id: string },
    target: string,
    drop: Drop,
  ) => boolean;
  /** A largura do palco mudou (em pixels): decide se cabe mais uma janela. */
  readonly measure: (width: number, height?: number) => void;
  /** A fração da largura de cada coluna (somam 1). */
  readonly widths: readonly number[];
  /** A fração da altura de cada janela na sua coluna (somam 1 por coluna). */
  readonly heightOf: (id: string) => number;
  /** Arrasta a divisa depois da coluna: ela e a seguinte trocam essa fração da largura. */
  readonly resizeColumn: (index: number, fraction: number) => void;
  /** Arrasta a divisa depois da janela, na coluna dela: ela e a de baixo trocam essa fração. */
  readonly resizeRow: (id: string, fraction: number) => void;
}

/** As frações dos pesos (somam 1). */
function shares(weights: readonly number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => (total > 0 ? weight / total : 0));
}

/** Os pesos com a divisa depois de `index` arrastada: os dois vizinhos trocam a fração, sem ficar menores que o mínimo. */
function shifted(weights: readonly number[], index: number, fraction: number): readonly number[] {
  const parts = shares(weights);
  const before = parts[index];
  const after = parts[index + 1];
  if (before === undefined || after === undefined) return weights;
  const shift = Math.max(SMALLEST - before, Math.min(fraction, after - SMALLEST));
  return parts.map((part, at) => {
    if (at === index) return part + shift;
    if (at === index + 1) return part - shift;
    return part;
  });
}

function same(a: Context, b: Context): boolean {
  return (
    a.kind === b.kind &&
    ('slug' in a ? a.slug : '') === ('slug' in b ? b.slug : '') &&
    ('project' in a ? a.project : undefined) === ('project' in b ? b.project : undefined)
  );
}

/** Há um rascunho só de agente e um só de sala: a criação aberta passa para o projeto pedido. */
function drafting(context: Context): boolean {
  return context.kind === 'new-agent' || context.kind === 'new-room';
}

/** As colunas sem a janela, e sem as colunas que ficarem vazias. */
function without(columns: Columns, id: string): Columns {
  return columns
    .map((column) => column.filter((tile) => tile !== id))
    .filter((column) => column.length > 0);
}

/** As colunas com a janela num lado de outra (ela sai de onde estava, se estava). */
function placed(columns: Columns, id: string, target: string, edge: Drop): Columns {
  if (id === target || edge === 'center') return columns;
  const rest = without(columns, id);
  const at = rest.findIndex((column) => column.includes(target));
  const column = rest[at];
  if (!column) return columns;
  if (edge === 'left' || edge === 'right') {
    const index = edge === 'left' ? at : at + 1;
    return [...rest.slice(0, index), [id], ...rest.slice(index)];
  }
  const row = column.indexOf(target) + (edge === 'bottom' ? 1 : 0);
  const stacked = [...column.slice(0, row), id, ...column.slice(row)];
  return rest.map((current, index) => (index === at ? stacked : current));
}

function contextOf(state: State, tab: string): Context {
  return state.contexts[tab] ?? { kind: 'welcome' };
}

/** As abas de todas as janelas, na ordem das colunas. */
function allTabs(state: State): string[] {
  return state.columns.flat().flatMap((id) => state.frames[id]?.tabs ?? []);
}

/** A janela de uma aba. */
function frameOf(state: State, tab: string): string | undefined {
  return state.columns.flat().find((id) => state.frames[id]?.tabs.includes(tab));
}

/** A aba à mostra na janela dela, e a janela em foco; uma janela escondida pela maximizada volta. */
function selected(state: State, tab: string): State {
  const id = frameOf(state, tab);
  const frame = id === undefined ? undefined : state.frames[id];
  if (id === undefined || !frame) return state;
  const maximized = state.maximized === id ? id : undefined;
  if (frame.active === tab && state.focused === id && maximized === state.maximized) return state;
  return {
    ...state,
    frames: { ...state.frames, [id]: { ...frame, active: tab } },
    focused: id,
    maximized,
  };
}

/** Se cabe mais uma coluna: até o máximo, e sem que nenhuma fique mais estreita que o mínimo. */
function fits(state: State): boolean {
  const count = state.columns.length + 1;
  if (count > MAX_COLUMNS) return false;
  if (state.room === undefined) return true;
  return (state.room - GUTTER * (count - 1)) / count >= WINDOW_MIN;
}

/**
 * A coluna que recebe mais uma janela embaixo: a com menos janelas (no empate, a mais à direita),
 * se ela ainda empilha mais uma e todas couberem na altura medida; nenhuma, sem altura medida.
 */
function stackable(state: State): number | undefined {
  const { tall } = state;
  if (tall === undefined) return undefined;
  const fewest = Math.min(...state.columns.map((column) => column.length));
  const index = state.columns.findLastIndex((column) => column.length === fewest);
  const count = fewest + 1;
  if (count > MAX_ROWS || (tall - GUTTER * (count - 1)) / count < ROW_MIN) return undefined;
  return index;
}

/** A janela que recebe uma aba nova: a maximizada, a em foco, ou a última. */
function receiver(state: State): string | undefined {
  const ids = state.columns.flat();
  if (state.maximized && ids.includes(state.maximized)) return state.maximized;
  if (state.focused && ids.includes(state.focused)) return state.focused;
  return ids.at(-1);
}

/** Uma janela nova, à direita de todas, com uma aba. */
function split(state: State, context: Context): State {
  const id = `w${state.next}`;
  const tab = `t${state.next}`;
  return {
    ...state,
    columns: [...state.columns, [id]],
    frames: { ...state.frames, [id]: { tabs: [tab], active: tab } },
    contexts: { ...state.contexts, [tab]: context },
    next: state.next + 1,
    focused: id,
    widths: undefined,
    heights: undefined,
  };
}

/** Uma janela nova, embaixo das da coluna dada, com uma aba. */
function under(state: State, index: number, context: Context): State {
  const id = `w${state.next}`;
  const tab = `t${state.next}`;
  return {
    ...state,
    columns: state.columns.map((column, at) => (at === index ? [...column, id] : column)),
    frames: { ...state.frames, [id]: { tabs: [tab], active: tab } },
    contexts: { ...state.contexts, [tab]: context },
    next: state.next + 1,
    focused: id,
    heights: undefined,
  };
}

/** Uma aba nova, à mostra, no fim da janela. */
function added(state: State, id: string, context: Context): State {
  const frame = state.frames[id];
  if (!frame) return split(state, context);
  const tab = `t${state.next}`;
  return {
    ...state,
    frames: { ...state.frames, [id]: { tabs: [...frame.tabs, tab], active: tab } },
    contexts: { ...state.contexts, [tab]: context },
    next: state.next + 1,
    focused: id,
  };
}

function opened(state: State, context: Context): State {
  const tabs = allTabs(state);
  const open = tabs.find((tab) => same(contextOf(state, tab), context));
  if (open) return selected(state, open);
  const reused =
    tabs.find((tab) => drafting(context) && contextOf(state, tab).kind === context.kind) ??
    tabs.find((tab) => contextOf(state, tab).kind === 'welcome');
  if (reused)
    return selected({ ...state, contexts: { ...state.contexts, [reused]: context } }, reused);
  const target = receiver(state);
  if (target === undefined || (state.maximized === undefined && fits(state)))
    return split(state, context);
  const below = state.maximized === undefined ? stackable(state) : undefined;
  if (below !== undefined) return under(state, below, context);
  return added(state, target, context);
}

/** As colunas sem a janela, e o resto do estado sem ela; sem nenhuma janela, as boas-vindas. */
function dropped(state: State, id: string): State {
  const columns = without(state.columns, id);
  const maximized = state.maximized === id ? undefined : state.maximized;
  const focused = state.focused === id ? undefined : state.focused;
  if (columns.length > 0)
    return { ...state, columns, maximized, focused, widths: undefined, heights: undefined };
  const fresh = state.next;
  return {
    columns: [[`w${fresh}`]],
    frames: { [`w${fresh}`]: { tabs: [`t${fresh}`], active: `t${fresh}` } },
    contexts: { [`t${fresh}`]: { kind: 'welcome' } },
    next: fresh + 1,
    room: state.room,
    tall: state.tall,
  };
}

/** A janela sem a aba: à mostra fica a vizinha da direita (ou a da esquerda); sem abas, ela sai. */
function detached(state: State, tab: string): State {
  const id = frameOf(state, tab);
  const frame = id === undefined ? undefined : state.frames[id];
  if (id === undefined || !frame) return state;
  const tabs = frame.tabs.filter((current) => current !== tab);
  if (tabs.length === 0) return dropped(state, id);
  const at = frame.tabs.indexOf(tab);
  const active =
    frame.active === tab ? (tabs[Math.min(at, tabs.length - 1)] ?? tabs[0] ?? '') : frame.active;
  return { ...state, frames: { ...state.frames, [id]: { tabs, active } } };
}

function closed(state: State, tab: string): State {
  const next = detached(state, tab);
  if (next === state) return state;
  const { [tab]: _gone, ...contexts } = next.contexts;
  return { ...next, contexts: next.contexts[tab] ? contexts : next.contexts };
}

function discarded(state: State, gone: (context: Context) => boolean): State {
  return allTabs(state)
    .filter((tab) => gone(contextOf(state, tab)))
    .reduce(closed, state);
}

/** As abas da janela passam para o fim da outra, e a que estava à mostra continua à mostra. */
function merged(state: State, id: string, target: string): State {
  const frame = state.frames[id];
  const into = state.frames[target];
  if (id === target || !frame || !into) return state;
  const next = dropped(state, id);
  return {
    ...next,
    frames: {
      ...next.frames,
      [target]: { tabs: [...into.tabs, ...frame.tabs], active: frame.active },
    },
    focused: target,
  };
}

function moved(state: State, id: string, target: string, drop: Drop): State {
  if (drop === 'center') return merged(state, id, target);
  const columns = placed(state.columns, id, target, drop);
  if (columns === state.columns) return state;
  return { ...state, columns, widths: undefined, heights: undefined };
}

function tabMoved(state: State, tab: string, target: string, drop: Drop): State {
  const from = frameOf(state, tab);
  const frame = from === undefined ? undefined : state.frames[from];
  if (from === undefined || !frame || !state.frames[target]) return state;
  // A aba sozinha é a janela inteira: soltá-la é mover (ou juntar) a janela.
  if (frame.tabs.length === 1) return moved(state, from, target, drop);
  if (drop === 'center') {
    if (from === target) return state;
    const rest = detached(state, tab);
    const into = rest.frames[target];
    if (!into) return state;
    return {
      ...rest,
      frames: { ...rest.frames, [target]: { tabs: [...into.tabs, tab], active: tab } },
      focused: target,
    };
  }
  const id = `w${state.next}`;
  const rest = detached({ ...state, next: state.next + 1 }, tab);
  return {
    ...rest,
    columns: placed(rest.columns, id, target, drop),
    frames: { ...rest.frames, [id]: { tabs: [tab], active: tab } },
    focused: id,
    widths: undefined,
    heights: undefined,
  };
}

function accepted(
  state: State,
  source: { readonly kind: 'window' | 'tab'; readonly id: string },
  target: string,
  drop: Drop,
): boolean {
  if (source.kind === 'window') return source.id !== target;
  const from = frameOf(state, source.id);
  if (from !== target) return from !== undefined;
  return drop !== 'center' && (state.frames[from]?.tabs.length ?? 0) > 1;
}

/** As janelas como as colunas mostram: o que cada uma tem e a aba à mostra. */
function tilesOf(state: State, columns: Columns): Tile[][] {
  return columns.map((column) =>
    column.map((id) => {
      const frame = state.frames[id] ?? { tabs: [], active: '' };
      return {
        id,
        context: contextOf(state, frame.active),
        tabs: frame.tabs.map((tab) => ({ id: tab, context: contextOf(state, tab) })),
        active: frame.active,
      };
    }),
  );
}

/**
 * As janelas da seção Agentes, em colunas lado a lado, cada uma com as suas abas, como um navegador:
 * o que cada aba mostra, e como abrir, trocar, fechar e mover abas e janelas. Começa com uma janela
 * só, nas boas-vindas. Abrir algo nunca tira outra coisa da tela: abre uma janela ao lado, até três
 * colunas e enquanto a largura der; depois, uma embaixo de outra, até duas por coluna e enquanto a
 * altura der; quando não cabe mais nenhuma, abre uma aba na janela em uso.
 */
export function useTiles(): Tiles {
  const [state, setState] = useState<State>(START);
  const widths = state.widths ?? state.columns.map(() => 1);
  return {
    columns: tilesOf(state, state.columns),
    tabs: allTabs(state).map((tab) => ({ id: tab, context: contextOf(state, tab) })),
    maximized: state.maximized,
    toggleMaximize: (id) =>
      setState((current) => ({
        ...current,
        maximized: current.maximized === id ? undefined : id,
      })),
    show: (tab, context) =>
      setState((current) => ({ ...current, contexts: { ...current.contexts, [tab]: context } })),
    open: (context) => setState((current) => opened(current, context)),
    close: (tab) => setState((current) => closed(current, tab)),
    select: (tab) => setState((current) => selected(current, tab)),
    focus: (id) =>
      setState((current) => (current.focused === id ? current : { ...current, focused: id })),
    discard: (gone) => setState((current) => discarded(current, gone)),
    move: (id, target, drop) => setState((current) => moved(current, id, target, drop)),
    moveTab: (tab, target, drop) => setState((current) => tabMoved(current, tab, target, drop)),
    accepts: (source, target, drop) => accepted(state, source, target, drop),
    measure: (room, tall) =>
      setState((current) =>
        current.room === room && current.tall === tall ? current : { ...current, room, tall },
      ),
    widths: shares(widths),
    heightOf: (id) => {
      const column = state.columns.find((ids) => ids.includes(id)) ?? [id];
      return shares(column.map((tile) => state.heights?.[tile] ?? 1))[column.indexOf(id)] ?? 1;
    },
    resizeColumn: (index, fraction) =>
      setState((current) => ({
        ...current,
        widths: shifted(current.widths ?? current.columns.map(() => 1), index, fraction),
      })),
    resizeRow: (id, fraction) =>
      setState((current) => {
        const column = current.columns.find((ids) => ids.includes(id));
        if (!column) return current;
        const weights = shifted(
          column.map((tile) => current.heights?.[tile] ?? 1),
          column.indexOf(id),
          fraction,
        );
        const heights = Object.fromEntries(column.map((tile, at) => [tile, weights[at] ?? 1]));
        return { ...current, heights: { ...current.heights, ...heights } };
      }),
  };
}
