import type { Context, Drop, TilesAction, TilesState } from '../reducers/tiles.reducer';

export type { Context, Drop } from '../reducers/tiles.reducer';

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

export interface Tiles {
  /** As colunas de janelas (com uma maximizada, as outras continuam aqui, só não aparecem). */
  readonly columns: readonly (readonly Tile[])[];
  /** Todas as abas abertas, de todas as janelas (as escondidas também). */
  readonly tabs: readonly Tab[];
  readonly maximized: string | undefined;
  /** O modo foco: uma janela só aparece, e abrir algo nunca divide a tela. */
  readonly single: boolean;
  /**
   * A janela que aparece sozinha, no lugar de todas: no modo foco, a que recebe as abas novas (a
   * maximizada, a em foco ou a última); fora dele, a maximizada, se alguma.
   */
  readonly alone: string | undefined;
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
  /**
   * No modo foco, abre algo numa aba por trás da janela sozinha, sem trocar o que está à mostra (já
   * aberto, nada muda); fora dele, o mesmo que `open`.
   */
  readonly openBehind: (context: Context) => void;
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

/** As janelas como as colunas mostram: o que cada uma tem e a aba à mostra. */
function tilesOf(state: TilesState): Tile[][] {
  const contextOf = (tab: string): Context => state.contexts[tab] ?? { kind: 'welcome' };
  return state.columns.map((column) =>
    column.map((id) => {
      const frame = state.frames[id] ?? { tabs: [], active: '' };
      return {
        id,
        context: contextOf(frame.active),
        tabs: frame.tabs.map((tab) => ({ id: tab, context: contextOf(tab) })),
        active: frame.active,
      };
    }),
  );
}

/** A janela que aparece sozinha: no modo foco, a maximizada, a em foco ou a última; fora, a maximizada. */
function aloneOf(state: TilesState, single: boolean): string | undefined {
  if (!single) return state.maximized;
  const ids = state.columns.flat();
  const kept = [state.maximized, state.focused].find((id) => id !== undefined && ids.includes(id));
  return kept ?? ids.at(-1);
}

/**
 * A vista de uma mesa: as janelas da seção Agentes, em colunas lado a lado, cada uma com as suas abas,
 * como um navegador. O layout dado (o de um contexto) muda pelas ações dadas, que o `tilesReducer`
 * decide (quem dá a mesa decide se abrir algo vale nela). No modo foco (`single`), uma janela só
 * aparece e abrir algo nunca divide a tela; o layout guardado não muda por isso.
 */
export function useTiles(
  state: TilesState,
  dispatch: (action: TilesAction) => void,
  single = false,
): Tiles {
  const columns = tilesOf(state);
  const tiles = columns.flat();
  const frameOf = (tab: string) => tiles.find((tile) => tile.tabs.some((item) => item.id === tab));
  const open = (context: Context): void => dispatch({ type: 'open', context, single });
  return {
    columns,
    tabs: tiles.flatMap((tile) => tile.tabs),
    maximized: state.maximized,
    single,
    alone: aloneOf(state, single),
    toggleMaximize: (id) => dispatch({ type: 'toggle-maximize', id }),
    show: (tab, context) => dispatch({ type: 'show', tab, context }),
    open,
    openBehind: single
      ? (context) => dispatch({ type: 'open', context, single, behind: true })
      : open,
    close: (tab) => dispatch({ type: 'close', tab }),
    select: (tab) => dispatch({ type: 'select', tab }),
    focus: (id) => dispatch({ type: 'focus', id }),
    discard: (gone) => dispatch({ type: 'discard', gone }),
    move: (id, target, drop) => dispatch({ type: 'move', id, target, drop }),
    moveTab: (tab, target, drop) => dispatch({ type: 'move-tab', tab, target, drop }),
    accepts: (source, target, drop) => {
      if (source.kind === 'window') return source.id !== target;
      const from = frameOf(source.id);
      if (from?.id !== target) return from !== undefined;
      return drop !== 'center' && from.tabs.length > 1;
    },
    measure: (room, tall) => dispatch({ type: 'measure', room, tall }),
    widths: state.widths ?? state.columns.map(() => 1 / state.columns.length),
    heightOf: (id) => {
      const column = state.columns.find((ids) => ids.includes(id)) ?? [id];
      return state.heights?.[id] ?? 1 / column.length;
    },
    resizeColumn: (index, fraction) => dispatch({ type: 'resize-column', index, fraction }),
    resizeRow: (id, fraction) => dispatch({ type: 'resize-row', id, fraction }),
  };
}
