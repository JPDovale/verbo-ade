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
  /** Uma execução de testes (o slug é o id dela), com o detalhe e a saída. */
  | { readonly kind: 'test-run'; readonly slug: string; readonly project: string }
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

type Columns = readonly (readonly string[])[];

interface Frame {
  /** As abas, da esquerda para a direita. */
  readonly tabs: readonly string[];
  readonly active: string;
}

/** O layout das janelas: colunas de janelas, cada uma com as suas abas. */
export interface TilesState {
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
  /** A fração da largura de cada coluna (somam 1); sem ela, todas iguais. Mudar a disposição a desfaz. */
  readonly widths?: readonly number[] | undefined;
  /** A fração da altura de cada janela na sua coluna (somam 1 por coluna); sem ela, todas iguais. */
  readonly heights?: Readonly<Record<string, number>> | undefined;
  /** A largura do palco das janelas, em pixels (sem ela, ainda não medida, uma janela nova sempre cabe). */
  readonly room?: number | undefined;
  /** A altura do palco, em pixels (sem medir, nenhuma coluna se divide na vertical). */
  readonly tall?: number | undefined;
}

/** O que muda as abas e as janelas. */
type Arranging =
  /** Troca o que uma aba mostra. */
  | { readonly type: 'show'; readonly tab: string; readonly context: Context }
  /** Abre algo sem perder o que está aberto. */
  | { readonly type: 'open'; readonly context: Context }
  /** Fecha uma aba; a janela sem abas sai; sem nenhuma janela, voltam as boas-vindas. */
  | { readonly type: 'close'; readonly tab: string }
  /** Põe uma aba à mostra na janela dela. */
  | { readonly type: 'select'; readonly tab: string }
  /** Fecha todas as abas cujo conteúdo é dos que saem. */
  | { readonly type: 'discard'; readonly gone: (context: Context) => boolean }
  /** Leva uma janela para um lado de outra, ou junta as abas dela às da outra (o centro). */
  | { readonly type: 'move'; readonly id: string; readonly target: string; readonly drop: Drop }
  /** Leva uma aba para outra janela (o centro) ou para uma janela nova num lado dela. */
  | {
      readonly type: 'move-tab';
      readonly tab: string;
      readonly target: string;
      readonly drop: Drop;
    };

/** O que muda o tamanho, o foco e a maximizada, sem mexer nas abas. */
type Sizing =
  /** Maximiza a janela (ela ocupa o lugar de todas) ou a devolve ao lugar dela. */
  | { readonly type: 'toggle-maximize'; readonly id: string }
  /** A pessoa mexeu nesta janela: as abas novas vão para ela. */
  | { readonly type: 'focus'; readonly id: string }
  /** O palco mudou de tamanho (em pixels). */
  | { readonly type: 'measure'; readonly room: number; readonly tall?: number | undefined }
  /** Arrasta a divisa depois da coluna: ela e a seguinte trocam essa fração da largura. */
  | { readonly type: 'resize-column'; readonly index: number; readonly fraction: number }
  /** Arrasta a divisa depois da janela, na coluna dela: ela e a de baixo trocam essa fração. */
  | { readonly type: 'resize-row'; readonly id: string; readonly fraction: number };

/** O que muda o layout. */
export type TilesAction = Arranging | Sizing;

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

/** As frações dos pesos (somam 1). */
function shares(weights: readonly number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => (total > 0 ? weight / total : 0));
}

/** As frações com a divisa depois de `index` arrastada: os dois vizinhos trocam a fração, sem ficar menores que o mínimo. */
function shifted(weights: readonly number[], index: number, fraction: number): readonly number[] {
  const parts = shares(weights);
  const before = parts[index];
  const after = parts[index + 1];
  if (before === undefined || after === undefined) return parts;
  const shift = Math.max(SMALLEST - before, Math.min(fraction, after - SMALLEST));
  return shares(
    parts.map((part, at) => {
      if (at === index) return part + shift;
      if (at === index + 1) return part - shift;
      return part;
    }),
  );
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

function contextOf(state: TilesState, tab: string): Context {
  return state.contexts[tab] ?? { kind: 'welcome' };
}

/** As abas de todas as janelas, na ordem das colunas. */
function allTabs(state: TilesState): string[] {
  return state.columns.flat().flatMap((id) => state.frames[id]?.tabs ?? []);
}

/** A janela de uma aba. */
function frameOf(state: TilesState, tab: string): string | undefined {
  return state.columns.flat().find((id) => state.frames[id]?.tabs.includes(tab));
}

/** A aba à mostra na janela dela, e a janela em foco; uma janela escondida pela maximizada volta. */
function selected(state: TilesState, tab: string): TilesState {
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
function fits(state: TilesState): boolean {
  const count = state.columns.length + 1;
  if (count > MAX_COLUMNS) return false;
  if (state.room === undefined) return true;
  return (state.room - GUTTER * (count - 1)) / count >= WINDOW_MIN;
}

/**
 * A coluna que recebe mais uma janela embaixo: a com menos janelas (no empate, a mais à direita),
 * se ela ainda empilha mais uma e todas couberem na altura medida; nenhuma, sem altura medida.
 */
function stackable(state: TilesState): number | undefined {
  const { tall } = state;
  if (tall === undefined) return undefined;
  const fewest = Math.min(...state.columns.map((column) => column.length));
  const index = state.columns.findLastIndex((column) => column.length === fewest);
  const count = fewest + 1;
  if (count > MAX_ROWS || (tall - GUTTER * (count - 1)) / count < ROW_MIN) return undefined;
  return index;
}

/** A janela que recebe uma aba nova: a maximizada, a em foco, ou a última. */
function receiver(state: TilesState): string | undefined {
  const ids = state.columns.flat();
  if (state.maximized && ids.includes(state.maximized)) return state.maximized;
  if (state.focused && ids.includes(state.focused)) return state.focused;
  return ids.at(-1);
}

/** Uma janela nova, à direita de todas, com uma aba. */
function split(state: TilesState, context: Context): TilesState {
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
function under(state: TilesState, index: number, context: Context): TilesState {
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
function added(state: TilesState, id: string, context: Context): TilesState {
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

/**
 * Abre algo sem perder o que está aberto: se já está numa aba, ela volta à mostra; senão, no lugar
 * das boas-vindas (ou do rascunho da mesma criação); senão, numa janela nova à direita, se ela
 * couber na tela (até três colunas); senão, embaixo de outra, se a altura der (até duas por
 * coluna); senão, numa aba nova da janela em que a pessoa mexeu por último.
 */
function opened(state: TilesState, context: Context): TilesState {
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
function dropped(state: TilesState, id: string): TilesState {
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
function detached(state: TilesState, tab: string): TilesState {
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

function closed(state: TilesState, tab: string): TilesState {
  const next = detached(state, tab);
  if (next === state) return state;
  const { [tab]: _gone, ...contexts } = next.contexts;
  return { ...next, contexts: next.contexts[tab] ? contexts : next.contexts };
}

function discarded(state: TilesState, gone: (context: Context) => boolean): TilesState {
  return allTabs(state)
    .filter((tab) => gone(contextOf(state, tab)))
    .reduce(closed, state);
}

/** As abas da janela passam para o fim da outra, e a que estava à mostra continua à mostra. */
function merged(state: TilesState, id: string, target: string): TilesState {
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

function moved(state: TilesState, id: string, target: string, drop: Drop): TilesState {
  if (drop === 'center') return merged(state, id, target);
  const columns = placed(state.columns, id, target, drop);
  if (columns === state.columns) return state;
  return { ...state, columns, widths: undefined, heights: undefined };
}

function tabMoved(state: TilesState, tab: string, target: string, drop: Drop): TilesState {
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

function rowResized(state: TilesState, id: string, fraction: number): TilesState {
  const column = state.columns.find((ids) => ids.includes(id));
  if (!column) return state;
  const weights = shifted(
    column.map((tile) => state.heights?.[tile] ?? 1),
    column.indexOf(id),
    fraction,
  );
  const heights = Object.fromEntries(column.map((tile, at) => [tile, weights[at] ?? 1]));
  return { ...state, heights: { ...state.heights, ...heights } };
}

function measured(state: TilesState, room: number, tall: number | undefined): TilesState {
  return state.room === room && state.tall === tall ? state : { ...state, room, tall };
}

const SIZING: readonly TilesAction['type'][] = [
  'toggle-maximize',
  'focus',
  'measure',
  'resize-column',
  'resize-row',
];

function sizing(action: TilesAction): action is Sizing {
  return SIZING.includes(action.type);
}

function arranged(state: TilesState, action: Arranging): TilesState {
  switch (action.type) {
    case 'show':
      return { ...state, contexts: { ...state.contexts, [action.tab]: action.context } };
    case 'open':
      return opened(state, action.context);
    case 'close':
      return closed(state, action.tab);
    case 'select':
      return selected(state, action.tab);
    case 'discard':
      return discarded(state, action.gone);
    case 'move':
      return moved(state, action.id, action.target, action.drop);
    case 'move-tab':
      return tabMoved(state, action.tab, action.target, action.drop);
  }
}

function sized(state: TilesState, action: Sizing): TilesState {
  switch (action.type) {
    case 'toggle-maximize':
      return { ...state, maximized: state.maximized === action.id ? undefined : action.id };
    case 'focus':
      return state.focused === action.id ? state : { ...state, focused: action.id };
    case 'measure':
      return measured(state, action.room, action.tall);
    case 'resize-column':
      return {
        ...state,
        widths: shifted(state.widths ?? state.columns.map(() => 1), action.index, action.fraction),
      };
    case 'resize-row':
      return rowResized(state, action.id, action.fraction);
  }
}

/**
 * O layout das janelas da seção Agentes, em colunas lado a lado, cada uma com as suas abas, como um
 * navegador: abrir, trocar, fechar e mover abas e janelas. Abrir algo nunca tira outra coisa da
 * tela: abre uma janela ao lado, até três colunas e enquanto a largura der; depois, uma embaixo de
 * outra, até duas por coluna e enquanto a altura der; quando não cabe mais nenhuma, abre uma aba na
 * janela em uso.
 */
export function tilesReducer(state: TilesState, action: TilesAction): TilesState {
  return sizing(action) ? sized(state, action) : arranged(state, action);
}
