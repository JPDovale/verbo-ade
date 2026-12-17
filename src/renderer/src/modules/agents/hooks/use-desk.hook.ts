import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { deskStored } from '../../../../../shared/schemas/desk.schema';
import { LOCAL_MACHINE } from '../../../../../shared/schemas/remote.schema';
import type { Scope } from '../../browser/hooks/use-tabs.hook';
import type { Contexts } from '../../projects/hooks/use-contexts.hook';
import { useMoved, type Moved } from '../../projects/hooks/use-moved.hook';
import type { Sandboxes } from '../../projects/hooks/use-sandboxes.hook';
import {
  desksReducer,
  type DesksAction,
  type DesksState,
  type Known,
  type Owner,
} from '../reducers/desks.reducer';
import type { Context, TilesAction, TilesState } from '../reducers/tiles.reducer';
import { useFocusMode } from './use-focus-mode.hook';
import { useTiles, type Tiles } from './use-tiles.hook';

/** Onde a disposição das janelas de cada contexto fica guardada neste aparelho. */
const KEY = 'verbo-ade.desks';

/**
 * A chave das mesas de uma máquina: cada uma guarda as suas (duas têm a Pessoal, e podem ter a mesma
 * raiz e os mesmos ids de chat). A local fica na chave de sempre, para ninguém perder as janelas.
 */
function keyOf(machine: string): string {
  return machine === LOCAL_MACHINE ? KEY : `${KEY}:${machine}`;
}

/** A mesa de um contexto aberta nesta sessão: montada (escondida, fora do atual), guarda o que tem. */
export interface Parked {
  readonly key: string;
  readonly state: TilesState;
  readonly dispatch: (action: TilesAction) => void;
}

/** O que as mesas sabem do mundo: os contextos, os chats (`undefined`, sem a lista) e os sandboxes. */
export interface DeskSources {
  readonly contexts: Contexts;
  readonly chats: readonly Chat[] | undefined;
  readonly sandboxes: Sandboxes;
}

/** A mesa de trabalho: as janelas do contexto atual, as dos outros abertos e o que o navegador lembra. */
export interface Desk {
  /** O contexto atual (`''`, a Pessoal; um projeto, a raiz). */
  readonly key: string;
  /** As janelas do contexto atual. */
  readonly tiles: Tiles;
  /** O modo foco está ligado: uma janela só aparece, e nada divide a tela (em todas as mesas). */
  readonly focused: boolean;
  /** As mesas abertas nesta sessão (a atual também), na ordem em que foram abertas. */
  readonly parked: readonly Parked[];
  /** O navegador do contexto atual. */
  readonly browser: Scope;
  /** Os contextos em que um agente mexeu no navegador enquanto a pessoa estava em outro. */
  readonly browsing: readonly string[];
  /** De que contexto é um chat (pela pasta dele na biblioteca). */
  readonly chatOwner: (chat: string) => Owner;
  /** Um agente do contexto dado mexeu no navegador. */
  readonly drive: (key: string) => void;
}

const EMPTY: DesksState = { desks: {}, claimed: {}, shown: {}, browsing: [] };

/** A mesa de um contexto que ainda não tem uma: uma janela só, nas boas-vindas. */
const WELCOME: TilesState = {
  columns: [['w0']],
  frames: { w0: { tabs: ['t0'], active: 't0' } },
  contexts: { t0: { kind: 'welcome' } },
  next: 1,
};

/** O que é aberto pela raiz do projeto (o slug). */
const ROOTED: readonly Context['kind'][] = ['new-sandbox', 'tests', 'commands', 'mine'];

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * As mesas guardadas neste aparelho, cada uma lida à parte (com a versão do arquivo): uma que não se
 * lê (de uma versão sem migração, estragada) fica de fora, e as outras voltam. JSON quebrado é nada.
 */
function remembered(machine: string): DesksState {
  const saved = localStorage.getItem(keyOf(machine));
  if (saved === null) return EMPTY;
  try {
    const raw: unknown = JSON.parse(saved);
    if (!isRecord(raw)) return EMPTY;
    const desks = raw['desks'];
    if (!isRecord(desks)) return EMPTY;
    const valid = Object.entries(desks).flatMap(([key, desk]) => {
      const parsed = deskStored.safeParse({ ...raw, desks: { [key]: desk } });
      return parsed.success ? Object.entries(parsed.data.desks) : [];
    });
    return desksReducer(EMPTY, { type: 'restore', saved: Object.fromEntries(valid) });
  } catch {
    return EMPTY;
  }
}

/** Só as entradas das chaves dadas (as janelas e as abas que estão na mesa). */
function only<T>(record: Readonly<Record<string, T>>, keys: readonly string[]): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => keys.includes(key)));
}

/**
 * A mesa como fica salva: sem as criações de agente e de sala, sem as janelas e as abas que já
 * saíram e sem o tamanho do palco.
 */
function savedOf(desks: DesksState['desks']): unknown {
  return {
    version: 1,
    desks: Object.fromEntries(
      Object.entries(desks).map(([key, desk]) => {
        const kept =
          desksReducer({ ...EMPTY, desks: { [key]: desk } }, { type: 'switch', from: key, to: key })
            .desks[key] ?? desk;
        const { room: _room, tall: _tall, ...saved } = kept;
        const ids = kept.columns.flat();
        const frames = only(kept.frames, ids);
        const tabs = Object.values(frames).flatMap((frame) => frame.tabs);
        return [key, { ...saved, frames, contexts: only(kept.contexts, tabs) }];
      }),
    ),
  };
}

/** De que contexto é o sandbox de um id: sem a lista, não se sabe; fora dela, de nenhum. */
function sandboxOwner({ contexts, sandboxes }: DeskSources, id: string): Owner {
  if (sandboxes.state.status !== 'ready') return undefined;
  const found = sandboxes.find(id);
  return found ? contexts.ownerOf(found.path) : null;
}

/** De que contexto é o que uma aba mostra, pelo que se sabe agora. */
function ownerOfContext(sources: DeskSources, context: Context): Owner {
  const { contexts, chats } = sources;
  if (context.kind === 'chat')
    return contexts.ownerOf(
      chats?.find((chat) => chat.id === context.slug)?.project ?? context.project,
    );
  if (context.kind === 'sandbox') return sandboxOwner(sources, context.slug);
  if (ROOTED.includes(context.kind) && 'slug' in context) return contexts.ownerOf(context.slug);
  return contexts.ownerOf('project' in context ? context.project : undefined);
}

/** O que se sabe agora: cada lista, `undefined` enquanto carrega ou se falhou. */
function knownOf(sources: DeskSources): Known {
  const { contexts, chats, sandboxes } = sources;
  return {
    contexts: contexts.loading
      ? undefined
      : [...contexts.list.map((one) => one.key), ...contexts.failing],
    chats: chats && new Set(chats.map((chat) => chat.id)),
    sandboxes:
      sandboxes.state.status === 'ready'
        ? new Set(sandboxes.state.sandboxes.map((sandbox) => sandbox.id))
        : undefined,
    ownerOf: (context) => ownerOfContext(sources, context),
  };
}

/**
 * O que decide o que sai das mesas, numa linha: os contextos e, de cada aba de cada mesa, o dono e se
 * ela ainda existe. Só quando isso muda as mesas são conferidas de novo.
 */
function verdictOf(state: DesksState, known: Known): string {
  const tabs = Object.entries(state.desks).flatMap(([key, desk]) =>
    Object.entries(desk.contexts).map(([tab, context]) => [
      key,
      tab,
      known.ownerOf(context),
      context.kind === 'chat' ? known.chats?.has(context.slug) : undefined,
      context.kind === 'sandbox' ? known.sandboxes?.has(context.slug) : undefined,
    ]),
  );
  return JSON.stringify([known.contexts, tabs]);
}

/** De que contexto é um chat: sem a biblioteca, não se sabe; fora dela (apagado), de nenhum. */
function chatOwnerOf(sources: DeskSources, chat: string): Owner {
  if (sources.chats === undefined) return undefined;
  const found = sources.chats.find((one) => one.id === chat);
  return found ? sources.contexts.ownerOf(found.project) : null;
}

/** As mesas abertas nesta sessão: começa na do contexto dado, e cada outro visitado entra. */
function useVisited(key: string): readonly string[] {
  const [visited, setVisited] = useState<readonly string[]>([key]);
  if (!visited.includes(key)) setVisited([...visited, key]);
  return visited.includes(key) ? visited : [...visited, key];
}

/** Grava a disposição a cada mudança, e confere as mesas quando o que se sabe delas muda. */
function useKept(
  state: DesksState,
  known: Known,
  dispatch: Dispatch<DesksAction>,
  machine: string,
): void {
  useEffect(() => {
    localStorage.setItem(keyOf(machine), JSON.stringify(savedOf(state.desks)));
  }, [state.desks, machine]);
  const verdict = verdictOf(state, known);
  const settled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (settled.current === verdict) return;
    settled.current = verdict;
    dispatch({ type: 'settle', known });
  });
}

/**
 * As mesas de janelas, uma por contexto (o `desksReducer` decide): a do contexto dado é a que
 * aparece, e abrir algo só abre nela o que é dela. Lê a disposição guardada neste aparelho ao nascer
 * e a grava a cada mudança; tira só o que se sabe que não existe mais (uma lista carregando ou que
 * falhou não tira nada); segue o contexto que vai para outro repositório; e, ao trocar de contexto,
 * desfaz as criações de agente e de sala do que sai. As mesas são as da máquina dada (a em foco; sem
 * ela, a local): a árvore de cada máquina monta com as suas.
 */
export function useDesk(key: string, sources: DeskSources, machine = LOCAL_MACHINE): Desk {
  const [state, dispatch] = useReducer(desksReducer, machine, remembered);
  const known = knownOf(sources);
  useKept(state, known, dispatch, machine);
  useMoved(useCallback(({ from, to }: Moved) => dispatch({ type: 'move', from, to }), []));
  const previous = useRef(key);
  useEffect(() => {
    if (previous.current !== key) dispatch({ type: 'switch', from: previous.current, to: key });
    previous.current = key;
  }, [key]);
  const visited = useVisited(key);
  const deskDispatch =
    (desk: string) =>
    (action: TilesAction): void =>
      dispatch(
        action.type === 'open'
          ? {
              type: 'open',
              key: desk,
              context: action.context,
              owner: known.ownerOf(action.context),
              single: action.single,
              behind: action.behind,
            }
          : { type: 'arrange', key: desk, action },
      );
  const focus = useFocusMode();
  const tiles = useTiles(state.desks[key] ?? WELCOME, deskDispatch(key), focus.on);
  const claim = useCallback(
    (tabs: readonly string[]) => dispatch({ type: 'claim', key, tabs }),
    [key],
  );
  const remember = useCallback((tab: string) => dispatch({ type: 'show-tab', key, tab }), [key]);
  const chatOwner = (chat: string): Owner => chatOwnerOf(sources, chat);
  return {
    key,
    tiles,
    focused: focus.on,
    parked: visited
      .filter((one) => one === key || state.desks[one] !== undefined)
      .map((one) => ({
        key: one,
        state: state.desks[one] ?? WELCOME,
        dispatch: deskDispatch(one),
      })),
    browser: {
      key,
      ownerOf: chatOwner,
      claimed: state.claimed,
      claim,
      last: state.shown[key],
      remember,
    },
    browsing: state.browsing,
    chatOwner,
    drive: (owner) => dispatch({ type: 'drive', key: owner }),
  };
}
