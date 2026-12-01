import type { ReactElement, ReactNode } from 'react';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Moves } from './use-moves.hook';
import type { Context, Tiles } from './use-tiles.hook';

type Tile = Tiles['columns'][number][number];

/** Uma janela de chat (ou o começo de um): o que ela mostra e como ela se move, fecha e cresce. */
export interface ChatTile {
  /** O chat aberto; sem ele, o começo de um chat novo. */
  readonly chat: string | undefined;
  /** Onde um chat novo trabalha (a pasta do projeto); sem ele, a pasta de trabalho da conta. */
  readonly project: string | undefined;
  /** No chat novo, a escolha do espaço, no cabeçalho. */
  readonly space?: ReactNode;
  readonly close: () => void;
  readonly toggleMaximize: () => void;
  readonly maximized: boolean;
  readonly moves: Moves | undefined;
  /** O chat novo nasceu: a janela passa a mostrá-lo. */
  readonly opened: (id: string) => void;
  /** Mostra a janela do navegador do app (uma porta de um sandbox aberta pelo chat). */
  readonly browse?: (() => void) | undefined;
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
}

/** O chat de uma janela, se ela mostra um (ou o começo de um: `undefined`); nenhum, se não. */
function chatOf(
  context: Context,
): { readonly chat: string | undefined; readonly project: string | undefined } | undefined {
  if (context.kind === 'chat') return { chat: context.slug, project: context.project };
  return context.kind === 'new-chat' ? { chat: undefined, project: context.project } : undefined;
}

/**
 * Os chats entre as janelas da seção: quais estão abertos, como abrir um (no lugar das boas-vindas
 * ou de uma janela que não está criando nada) e, para a janela que mostra um chat, o que ela precisa.
 */
export function useChatTiles(
  tiles: Tiles,
  movesOf?: (id: string) => Moves,
): {
  /** Os chats abertos que são das pastas dadas (o começo de um novo, pela pasta em que vai nascer). */
  readonly openedIn: (folders: readonly (string | undefined)[]) => readonly (string | undefined)[];
  /** Abre um chat (sem id, um novo) na pasta dada. */
  readonly open: (id?: string, project?: string) => void;
  readonly tileOf: (tile: Tile) => ChatTile | undefined;
} {
  return {
    openedIn: (folders) =>
      tiles.columns.flat().flatMap((tile) => {
        const shown = chatOf(tile.context);
        return shown && folders.includes(shown.project) ? [shown.chat] : [];
      }),
    open: (id, project) =>
      tiles.open(
        id === undefined ? { kind: 'new-chat', project } : { kind: 'chat', slug: id, project },
      ),
    tileOf: (tile) => {
      const shown = chatOf(tile.context);
      if (!shown) return;
      return {
        chat: shown.chat,
        project: shown.project,
        close: () => tiles.close(tile.id),
        toggleMaximize: () => tiles.toggleMaximize(tile.id),
        maximized: tiles.maximized === tile.id,
        moves: movesOf?.(tile.id),
        browse: () => {
          // Maximizada, uma janela esconderia o navegador.
          if (tiles.maximized !== undefined) tiles.toggleMaximize(tiles.maximized);
          tiles.open({ kind: 'browser' });
        },
        opened: (created) =>
          tiles.show(tile.id, { kind: 'chat', slug: created, project: shown.project }),
      };
    },
  };
}
