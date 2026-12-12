import type { ReactElement, ReactNode } from 'react';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Moves } from './use-moves.hook';
import type { Context, Tab, Tiles } from './use-tiles.hook';

/** Uma janela de chat (ou o começo de um): o que ela mostra e como ela se move, fecha e cresce. */
export interface ChatTile {
  /** O chat aberto; sem ele, o começo de um chat novo. */
  readonly chat: string | undefined;
  /** Onde um chat novo trabalha (a pasta do projeto); sem ele, a pasta de trabalho da conta. */
  readonly project: string | undefined;
  readonly close: () => void;
  /** Fecha as abas que mostram estes chats (a tarefa arquivada sai da tela). */
  readonly closeChats: (ids: readonly string[]) => void;
  /** Maximiza a janela, ou a devolve ao lugar dela (no modo foco, nada maximiza). */
  readonly toggleMaximize?: (() => void) | undefined;
  readonly maximized: boolean;
  readonly moves: Moves | undefined;
  /** O chat novo nasceu: a janela passa a mostrá-lo. */
  readonly opened: (id: string) => void;
  /**
   * A aba está à mostra: é a da vez na janela dela, a janela não está atrás de outra que aparece
   * sozinha (a maximizada, ou a do modo foco) e a mesa é a do contexto atual (um chat só conta como
   * visto assim).
   */
  readonly shown: boolean;
  /** Mostra a janela do navegador do app (uma porta de um sandbox aberta pelo chat). */
  readonly browse?: (() => void) | undefined;
  /** Abre outro chat (um subagente que este chamou) numa janela ao lado, com a tela dividida. */
  readonly openBeside?: ((id: string) => void) | undefined;
}

/** Os agentes e as salas de um lugar, que os chats mostram (com quem cada um conversa) e oferecem. */
export interface Crew {
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
  /** Os agentes ou as salas do lugar ainda não chegaram (a barra mostra o esboço de cada chat). */
  readonly loading?: boolean | undefined;
}

/** A parte dos chats num grupo da barra lateral (a pasta pessoal ou um projeto). */
interface ChatsGroup {
  /** As pastas cujos chats são do grupo (`undefined`: os sem projeto, da pasta pessoal). */
  readonly folders: readonly (string | undefined)[];
  /** Os chats do grupo abertos nas janelas (`undefined`, o começo de um novo). */
  readonly opened: readonly (string | undefined)[];
  /** Abre um chat do grupo; sem id, começa um novo. */
  readonly open: (id?: string) => void;
  readonly crew: Crew;
  /** O que a pessoa procura na busca da barra (vazio: todas). */
  readonly query: string;
}

/**
 * Os chats dentro da seção (vindos de fora, para os módulos não se importarem em ciclo): a parte
 * deles em cada grupo da barra lateral e a janela, que recebe os agentes e as salas do lugar dela.
 */
export interface ChatsSlot {
  /** A lista dos chats ainda não chegou: a barra fica no esboço até ela chegar. */
  readonly loading?: boolean | undefined;
  readonly renderSection: (group: ChatsGroup) => ReactNode;
  readonly renderWindow: (tile: ChatTile, crew: Crew) => ReactElement;
  /**
   * As conversas arquivadas de um lugar, na galeria dele (as pastas do lugar, os agentes e as salas
   * dele, e como abrir uma).
   */
  readonly renderArchived?:
    | ((place: {
        readonly folders: readonly (string | undefined)[];
        readonly crew: Crew;
        readonly open: (id: string) => void;
      }) => ReactNode)
    | undefined;
  /** O sinal do estado de um chat, na aba dele (trabalhando, esperando, terminado sem ser visto). */
  readonly renderMark?: ((id: string) => ReactNode) | undefined;
  /** O título de um chat (para o nome da aba dele), se ele tem um. */
  readonly titleOf?: ((id: string) => string | undefined) | undefined;
  /** O rosto pequeno de um chat (o mascote do agente, a marca do provedor), se ele existe. */
  readonly renderFace?: ((id: string, crew: Crew) => ReactNode) | undefined;
}

/** O chat de uma janela, se ela mostra um (ou o começo de um: `undefined`); nenhum, se não. */
function chatOf(
  context: Context,
): { readonly chat: string | undefined; readonly project: string | undefined } | undefined {
  if (context.kind === 'chat') return { chat: context.slug, project: context.project };
  return context.kind === 'new-chat' ? { chat: undefined, project: context.project } : undefined;
}

/**
 * Os chats entre as abas da seção: quais estão abertos (à mostra ou não), como abrir um (sem tirar
 * outro da tela) e, para a aba que mostra um chat, o que ela precisa.
 */
export function useChatTiles(tiles: Tiles): {
  /** Os chats abertos que são das pastas dadas (o começo de um novo, pela pasta em que vai nascer). */
  readonly openedIn: (folders: readonly (string | undefined)[]) => readonly (string | undefined)[];
  /** Abre um chat (sem id, um novo) na pasta dada. */
  readonly open: (id?: string, project?: string) => void;
  /**
   * O que a aba (da janela dada, que se move assim) precisa para mostrar um chat; nada, se ela não
   * mostra um. Numa mesa escondida (de outro contexto), o chat nunca está à mostra.
   */
  readonly tileOf: (
    tab: Tab,
    window: string,
    moves?: Moves,
    present?: boolean,
  ) => ChatTile | undefined;
} {
  return {
    openedIn: (folders) =>
      tiles.tabs.flatMap((tab) => {
        const shown = chatOf(tab.context);
        return shown && folders.includes(shown.project) ? [shown.chat] : [];
      }),
    open: (id, project) =>
      tiles.open(
        id === undefined ? { kind: 'new-chat', project } : { kind: 'chat', slug: id, project },
      ),
    tileOf: (tab, window, moves, present = true) => {
      const shown = chatOf(tab.context);
      if (!shown) return;
      const active = tiles.columns.flat().find(({ id }) => id === window)?.active === tab.id;
      return {
        chat: shown.chat,
        project: shown.project,
        shown: present && active && (tiles.alone === undefined || tiles.alone === window),
        close: () => tiles.close(tab.id),
        closeChats: (ids) =>
          tiles.discard((context) => context.kind === 'chat' && ids.includes(context.slug)),
        toggleMaximize: tiles.single ? undefined : () => tiles.toggleMaximize(window),
        maximized: tiles.maximized === window,
        moves,
        browse: () => {
          // Maximizada, uma janela esconderia o navegador (no modo foco, ele vira aba à mostra).
          if (!tiles.single && tiles.maximized !== undefined) tiles.toggleMaximize(tiles.maximized);
          tiles.open({ kind: 'browser' });
        },
        openBeside: (id) => {
          // Maximizada, a janela ficaria com o chat numa aba, em vez de dividir a tela (no modo
          // foco, nada divide: ele vira aba à mostra).
          if (!tiles.single && tiles.maximized !== undefined) tiles.toggleMaximize(tiles.maximized);
          tiles.open({ kind: 'chat', slug: id, project: shown.project });
        },
        opened: (created) =>
          tiles.show(tab.id, { kind: 'chat', slug: created, project: shown.project }),
      };
    },
  };
}
