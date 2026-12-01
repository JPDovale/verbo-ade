import { useState } from 'react';

/** De onde vem o que a janela mostra: o projeto (a pasta dele); sem um, a pasta pessoal. */
interface Placed {
  readonly project?: string | undefined;
}

/** O que uma janela mostra. */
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
  /** As configurações da pessoa no projeto (o slug é a raiz dele). */
  | { readonly kind: 'mine'; readonly slug: string }
  /** O navegador embutido. */
  | { readonly kind: 'browser' };

/** Os lados de uma janela onde outra pode ser solta. */
type Edge = 'left' | 'right' | 'top' | 'bottom';

interface Tile {
  readonly id: string;
  readonly context: Context;
}

type Columns = readonly (readonly string[])[];

interface State {
  /** As colunas de janelas, da esquerda para a direita; cada uma, de cima para baixo. */
  readonly columns: Columns;
  readonly contexts: Readonly<Record<string, Context>>;
  /** O número da próxima janela (os ids são `w0`, `w1`…). */
  readonly next: number;
  /** A janela maximizada, que ocupa o lugar de todas, se alguma. */
  readonly maximized?: string | undefined;
  /** O peso de cada coluna (o padrão é 1); mudar a disposição volta todos ao padrão. */
  readonly widths?: readonly number[] | undefined;
  /** O peso de cada janela na sua coluna (o padrão é 1). */
  readonly heights?: Readonly<Record<string, number>> | undefined;
}

/** O menor pedaço que uma área pode ficar, em fração do espaço. */
const SMALLEST = 0.2;

const START: State = { columns: [['w0']], contexts: { w0: { kind: 'welcome' } }, next: 1 };

export interface Tiles {
  /** As colunas à mostra: todas, ou só a janela maximizada. */
  readonly columns: readonly (readonly Tile[])[];
  readonly maximized: string | undefined;
  /** Maximiza a janela (ela ocupa o lugar de todas) ou a devolve ao lugar dela. */
  readonly toggleMaximize: (id: string) => void;
  /** Troca o que uma janela mostra (as boas-vindas viram a criação; a criação vira o que nasceu). */
  readonly show: (id: string, context: Context) => void;
  /**
   * Abre algo pela barra lateral: no lugar das boas-vindas, se houver; um agente ou uma sala, no
   * lugar da janela principal, se ela não estiver criando; senão, numa janela nova, à direita.
   */
  readonly open: (context: Context) => void;
  /** Fecha uma janela; sem nenhuma, voltam as boas-vindas. */
  readonly close: (id: string) => void;
  /** Fecha todas as janelas cujo conteúdo é dos que saem (um projeto fechado). */
  readonly discard: (gone: (context: Context) => boolean) => void;
  /** Leva uma janela para um lado de outra. */
  readonly move: (id: string, target: string, edge: Edge) => void;
  /** A fração da largura de cada coluna à mostra (somam 1). */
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

function creating(context: Context): boolean {
  return (
    context.kind === 'new-agent' || context.kind === 'new-room' || context.kind === 'new-sandbox'
  );
}

/** As colunas sem a janela, e sem as colunas que ficarem vazias. */
function without(columns: Columns, id: string): Columns {
  return columns
    .map((column) => column.filter((tile) => tile !== id))
    .filter((column) => column.length > 0);
}

/** O que fica numa janela só sua: a criação de algo e o navegador (nada toma o lugar deles, nem eles o de outra). */
function apart(context: Context): boolean {
  return creating(context) || context.kind === 'browser';
}

/** A janela onde algo aberto pela barra deve aparecer, se alguma serve. */
function slotFor(state: State, context: Context): string | undefined {
  const ids = state.columns.flat();
  const contextOf = (id: string): Context => state.contexts[id] ?? { kind: 'welcome' };
  const welcome = ids.find((id) => contextOf(id).kind === 'welcome');
  if (welcome || apart(context)) return welcome;
  return ids.find((id) => !apart(contextOf(id)));
}

function opened(state: State, context: Context): State {
  if (state.columns.flat().some((id) => same(state.contexts[id] ?? { kind: 'welcome' }, context)))
    return state;
  const draft = state.columns
    .flat()
    .find((id) => drafting(context) && state.contexts[id]?.kind === context.kind);
  const slot = draft ?? slotFor(state, context);
  if (slot) return { ...state, contexts: { ...state.contexts, [slot]: context } };
  const id = `w${state.next}`;
  return {
    ...state,
    columns: [...state.columns, [id]],
    contexts: { ...state.contexts, [id]: context },
    next: state.next + 1,
    widths: undefined,
    heights: undefined,
  };
}

function closed(state: State, id: string): State {
  const columns = without(state.columns, id);
  const maximized = state.maximized === id ? undefined : state.maximized;
  if (columns.length > 0)
    return { ...state, columns, maximized, widths: undefined, heights: undefined };
  const fresh = `w${state.next}`;
  return { columns: [[fresh]], contexts: { [fresh]: { kind: 'welcome' } }, next: state.next + 1 };
}

function discarded(state: State, gone: (context: Context) => boolean): State {
  return state.columns
    .flat()
    .filter((id) => gone(state.contexts[id] ?? { kind: 'welcome' }))
    .reduce(closed, state);
}

function moved(columns: Columns, id: string, target: string, edge: Edge): Columns {
  if (id === target) return columns;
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

/**
 * As janelas da seção Agentes, em colunas lado a lado: o que cada uma mostra, e como abrir, trocar,
 * fechar e mover. Começa com uma janela só, nas boas-vindas.
 */
export function useTiles(): Tiles {
  const [state, setState] = useState<State>(START);
  const shown =
    state.maximized && state.columns.flat().includes(state.maximized)
      ? [[state.maximized]]
      : state.columns;
  const widths = shown === state.columns && state.widths ? state.widths : shown.map(() => 1);
  const heightsOf = (column: readonly string[]): number[] =>
    column.map((id) => state.heights?.[id] ?? 1);
  return {
    columns: shown.map((column) =>
      column.map((id) => ({ id, context: state.contexts[id] ?? { kind: 'welcome' } })),
    ),
    maximized: state.maximized,
    toggleMaximize: (id) =>
      setState((current) => ({
        ...current,
        maximized: current.maximized === id ? undefined : id,
      })),
    show: (id, context) =>
      setState((current) => ({ ...current, contexts: { ...current.contexts, [id]: context } })),
    open: (context) => setState((current) => opened(current, context)),
    close: (id) => setState((current) => closed(current, id)),
    discard: (gone) => setState((current) => discarded(current, gone)),
    move: (id, target, edge) =>
      setState((current) => ({
        ...current,
        columns: moved(current.columns, id, target, edge),
        widths: undefined,
        heights: undefined,
      })),
    widths: shares(widths),
    heightOf: (id) => {
      const column = shown.find((ids) => ids.includes(id)) ?? [id];
      return shares(heightsOf(column))[column.indexOf(id)] ?? 1;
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
