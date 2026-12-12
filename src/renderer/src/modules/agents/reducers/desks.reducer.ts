import { tilesReducer, type Context, type TilesAction, type TilesState } from './tiles.reducer';

/** A mesa de um contexto como fica salva: sem o tamanho do palco, que se mede de novo. */
type SavedDesk = Omit<TilesState, 'room' | 'tall'>;

/**
 * De que contexto é algo: a chave dele (`''`, a Pessoal; um projeto, pela raiz); `null`, de nenhum
 * contexto aberto; `undefined`, ainda não se sabe (uma lista carregando, ou que falhou).
 */
export type Owner = string | null | undefined;

/** As mesas de janelas, uma por contexto, e o que o navegador lembra de cada um (só na memória). */
export interface DesksState {
  /** A mesa de cada contexto, pela chave dele. */
  readonly desks: Readonly<Record<string, TilesState>>;
  /** As abas do navegador sem dono (as da pessoa) e o contexto em que cada uma foi vista primeiro. */
  readonly claimed: Readonly<Record<string, string>>;
  /** A última aba do navegador que cada contexto mostrou. */
  readonly shown: Readonly<Record<string, string>>;
  /** Os contextos em que um agente mexeu no navegador desde a última vez que a pessoa os abriu. */
  readonly browsing: readonly string[];
}

/** O que se sabe agora para decidir o que sai: cada lista, `undefined` enquanto carrega ou se falhou. */
export interface Known {
  /**
   * As chaves dos contextos abertos (os projetos sem `primary`) e as dos projetos que não se
   * descreveram agora (desconhecidos, não saem), sem a Pessoal.
   */
  readonly contexts: readonly string[] | undefined;
  /** Os ids dos chats da biblioteca. */
  readonly chats: ReadonlySet<string> | undefined;
  /** Os ids dos sandboxes. */
  readonly sandboxes: ReadonlySet<string> | undefined;
  /** De que contexto é o que uma aba mostra. */
  readonly ownerOf: (context: Context) => Owner;
}

export type DesksAction =
  /** Uma mudança de layout na mesa do contexto dado (abrir passa por `open`). */
  | { readonly type: 'arrange'; readonly key: string; readonly action: TilesAction }
  /**
   * Abre algo na mesa do contexto dado, se é dele (o dono dado): de outro contexto, de nenhum ou de
   * dono desconhecido, nada muda. As boas-vindas, o chat novo, o navegador e as automações são de
   * qualquer contexto. `single` e `behind` vão ao `tilesReducer` (o modo foco e a aba por trás).
   */
  | {
      readonly type: 'open';
      readonly key: string;
      readonly context: Context;
      readonly owner: Owner;
      readonly single?: boolean | undefined;
      readonly behind?: boolean | undefined;
    }
  /** Começa nas mesas salvas: cada uma incoerente começa nas boas-vindas; as criações não voltam. */
  | { readonly type: 'restore'; readonly saved: Readonly<Record<string, SavedDesk>> }
  /**
   * Tira o que se sabe que não existe mais (ou que passou a outro contexto); o desconhecido fica. Um
   * contexto fechado leva junto a mesa e o que o navegador lembra dele.
   */
  | { readonly type: 'settle'; readonly known: Known }
  /** Esquece a mesa de um contexto e o que o navegador lembra dele. */
  | { readonly type: 'forget'; readonly key: string }
  /** O contexto de um projeto foi para outro repositório: a mesa (e o que o navegador lembra) vai junto. */
  | { readonly type: 'move'; readonly from: string; readonly to: string }
  /**
   * A pessoa sai de um contexto para outro: as criações de agente e de sala do que sai se desfazem, e
   * o sinal do navegador do que entra se apaga.
   */
  | { readonly type: 'switch'; readonly from: string; readonly to: string }
  /** As abas do navegador sem dono vistas agora pela primeira vez passam a ser do contexto dado. */
  | { readonly type: 'claim'; readonly key: string; readonly tabs: readonly string[] }
  /** O contexto mostrou esta aba do navegador. */
  | { readonly type: 'show-tab'; readonly key: string; readonly tab: string }
  /** Um agente do contexto mexeu no navegador (a aba do contexto ganha o sinal). */
  | { readonly type: 'drive'; readonly key: string };

/** Uma mesa nova: uma janela só, nas boas-vindas. */
const START: TilesState = {
  columns: [['w0']],
  frames: { w0: { tabs: ['t0'], active: 't0' } },
  contexts: { t0: { kind: 'welcome' } },
  next: 1,
};

/** O que é de qualquer contexto: abre sempre na mesa atual, e nunca sai por ser de outro. */
const ANYWHERE: readonly Context['kind'][] = ['welcome', 'new-chat', 'browser', 'automations'];

/** As criações, que não sobrevivem a sair do contexto nem são salvas. */
function drafting(context: Context): boolean {
  return context.kind === 'new-agent' || context.kind === 'new-room';
}

function deskOf(state: DesksState, key: string): TilesState {
  return state.desks[key] ?? START;
}

/** As mesas com a do contexto dado trocada (a mesma, quando nada mudou). */
function withDesk(state: DesksState, key: string, desk: TilesState): DesksState {
  if (state.desks[key] === desk) return state;
  return { ...state, desks: { ...state.desks, [key]: desk } };
}

function arranged(state: DesksState, key: string, action: TilesAction): DesksState {
  return withDesk(state, key, tilesReducer(deskOf(state, key), action));
}

function opened(state: DesksState, action: Extract<DesksAction, { type: 'open' }>): DesksState {
  const { key, context, owner, single, behind } = action;
  if (!ANYWHERE.includes(context.kind) && owner !== key) return state;
  return arranged(state, key, { type: 'open', context, single, behind });
}

/** Os números dos ids (`w3`, `t7`): o próximo tem de ser maior que todos. */
function numberOf(id: string): number {
  return Number(id.slice(1));
}

/** Se as janelas, as abas e o que cada uma mostra se encaixam: cada coisa num lugar só. */
function coherent(saved: SavedDesk): boolean {
  const ids = saved.columns.flat();
  const tabs = ids.flatMap((id) => saved.frames[id]?.tabs ?? []);
  const numbers = [...ids, ...tabs].map(numberOf);
  return (
    ids.length > 0 &&
    saved.columns.every((column) => column.length > 0) &&
    new Set(ids).size === ids.length &&
    new Set(tabs).size === tabs.length &&
    numbers.every((number) => Number.isInteger(number) && number < saved.next) &&
    ids.every((id) => {
      const frame = saved.frames[id];
      return frame !== undefined && frame.tabs.length > 0 && frame.tabs.includes(frame.active);
    }) &&
    tabs.every((tab) => saved.contexts[tab] !== undefined)
  );
}

/** A mesa salva como o layout a usa: os tamanhos só quando batem com as janelas; sem as criações. */
function restored(saved: SavedDesk): TilesState {
  if (!coherent(saved)) return START;
  const ids = saved.columns.flat();
  const desk: TilesState = {
    columns: saved.columns,
    frames: saved.frames,
    contexts: saved.contexts,
    next: saved.next,
    focused: saved.focused !== undefined && ids.includes(saved.focused) ? saved.focused : undefined,
    maximized:
      saved.maximized !== undefined && ids.includes(saved.maximized) ? saved.maximized : undefined,
    widths: saved.widths?.length === saved.columns.length ? saved.widths : undefined,
    heights:
      saved.heights && Object.keys(saved.heights).every((id) => ids.includes(id))
        ? saved.heights
        : undefined,
  };
  return tilesReducer(desk, { type: 'discard', gone: drafting });
}

/** Se a aba sai da mesa do contexto: o que se sabe que não existe mais, ou que é de outro contexto. */
function gone(known: Known, key: string, context: Context): boolean {
  if (context.kind === 'chat' && known.chats && !known.chats.has(context.slug)) return true;
  if (context.kind === 'sandbox' && known.sandboxes && !known.sandboxes.has(context.slug))
    return true;
  if (ANYWHERE.includes(context.kind)) return false;
  const owner = known.ownerOf(context);
  return owner !== undefined && owner !== key;
}

/**
 * As mesas e o que o navegador lembra sem o dos contextos dados: as abas da pessoa vistas neles ficam
 * sem contexto (o próximo que as mostrar as leva). A mesma, quando nada é deles.
 */
function dropped(state: DesksState, keys: readonly string[]): DesksState {
  const out = (key: string): boolean => keys.includes(key);
  const touched = keys.some(
    (key) =>
      state.desks[key] !== undefined ||
      state.shown[key] !== undefined ||
      state.browsing.includes(key) ||
      Object.values(state.claimed).includes(key),
  );
  if (!touched) return state;
  return {
    desks: Object.fromEntries(Object.entries(state.desks).filter(([key]) => !out(key))),
    claimed: Object.fromEntries(Object.entries(state.claimed).filter(([, key]) => !out(key))),
    shown: Object.fromEntries(Object.entries(state.shown).filter(([key]) => !out(key))),
    browsing: state.browsing.filter((key) => !out(key)),
  };
}

function settled(state: DesksState, known: Known): DesksState {
  const { contexts } = known;
  const remembered = [
    ...Object.keys(state.desks),
    ...Object.values(state.claimed),
    ...Object.keys(state.shown),
    ...state.browsing,
  ];
  const closed =
    contexts === undefined ? [] : remembered.filter((key) => key !== '' && !contexts.includes(key));
  const open = dropped(state, closed);
  const desks = Object.entries(open.desks).map(([key, desk]): [string, TilesState] => [
    key,
    tilesReducer(desk, { type: 'discard', gone: (context) => gone(known, key, context) }),
  ]);
  const same = desks.every(([key, desk]) => open.desks[key] === desk);
  return same ? open : { ...open, desks: Object.fromEntries(desks) };
}

/** O registro sem a chave dada. */
function omitted<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([current]) => current !== key));
}

/** O registro com o que estava na chave `from` passado para `to`. */
function rekeyed<T>(
  record: Readonly<Record<string, T>>,
  from: string,
  to: string,
): Readonly<Record<string, T>> {
  const value = record[from];
  return value === undefined ? record : { ...omitted(record, from), [to]: value };
}

function moved(state: DesksState, from: string, to: string): DesksState {
  if (from === to) return state;
  return {
    desks: rekeyed(state.desks, from, to),
    claimed: Object.fromEntries(
      Object.entries(state.claimed).map(([tab, key]) => [tab, key === from ? to : key]),
    ),
    shown: rekeyed(state.shown, from, to),
    browsing: state.browsing.map((key) => (key === from ? to : key)),
  };
}

function switched(state: DesksState, from: string, to: string): DesksState {
  const desk = state.desks[from];
  const left = desk
    ? withDesk(state, from, tilesReducer(desk, { type: 'discard', gone: drafting }))
    : state;
  if (!left.browsing.includes(to)) return left;
  return { ...left, browsing: left.browsing.filter((key) => key !== to) };
}

function claimedBy(state: DesksState, key: string, tabs: readonly string[]): DesksState {
  const fresh = tabs.filter((tab) => state.claimed[tab] === undefined);
  if (fresh.length === 0) return state;
  return {
    ...state,
    claimed: { ...state.claimed, ...Object.fromEntries(fresh.map((tab) => [tab, key])) },
  };
}

function browsed(state: DesksState, action: DesksAction): DesksState {
  switch (action.type) {
    case 'claim':
      return claimedBy(state, action.key, action.tabs);
    case 'show-tab':
      return state.shown[action.key] === action.tab
        ? state
        : { ...state, shown: { ...state.shown, [action.key]: action.tab } };
    case 'drive':
      return state.browsing.includes(action.key)
        ? state
        : { ...state, browsing: [...state.browsing, action.key] };
    default:
      return state;
  }
}

/**
 * As mesas de janelas, uma por contexto, cada uma isolada: uma ação de layout vale só na mesa do
 * contexto dado, e abrir algo só abre na mesa do contexto de que ele é. Começa nas mesas salvas,
 * tira só o que se sabe que não existe mais, segue o contexto que vai para outro repositório e
 * lembra, de cada contexto, as abas do navegador que são dele, a última que ele mostrou e se um
 * agente dele mexeu no navegador enquanto a pessoa estava em outro.
 */
export function desksReducer(state: DesksState, action: DesksAction): DesksState {
  switch (action.type) {
    case 'arrange':
      return arranged(state, action.key, action.action);
    case 'open':
      return opened(state, action);
    case 'restore':
      return {
        ...state,
        desks: Object.fromEntries(
          Object.entries(action.saved).map(([key, saved]) => [key, restored(saved)]),
        ),
      };
    case 'settle':
      return settled(state, action.known);
    case 'forget':
      return dropped(state, [action.key]);
    case 'move':
      return moved(state, action.from, action.to);
    case 'switch':
      return switched(state, action.from, action.to);
    default:
      return browsed(state, action);
  }
}
