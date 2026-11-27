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
  readonly close: () => void;
  readonly toggleMaximize: () => void;
  readonly maximized: boolean;
  readonly moves: Moves | undefined;
  /** O chat novo nasceu: a janela passa a mostrá-lo. */
  readonly opened: (id: string) => void;
}

/** Os agentes e as salas da seção, que os chats mostram (com quem cada um conversa) e oferecem. */
export interface Crew {
  readonly agents: readonly Agent[];
  readonly rooms: readonly Room[];
}

/**
 * Os chats dentro da seção (vindos de fora, para os módulos não se importarem em ciclo): a parte
 * deles na barra lateral, com quais estão abertos (`undefined`, o começo de um novo) e como abrir um
 * (sem id, um novo), e a janela; as duas recebem os agentes e as salas.
 */
export interface ChatsSlot {
  readonly renderSection: (
    opened: readonly (string | undefined)[],
    open: (id?: string) => void,
    crew: Crew,
  ) => ReactNode;
  readonly renderWindow: (tile: ChatTile, crew: Crew) => ReactElement;
}

/** O chat de uma janela, se ela mostra um (ou o começo de um: `undefined`); nenhum, se não. */
function chatOf(context: Context): { readonly chat: string | undefined } | undefined {
  if (context.kind === 'chat') return { chat: context.slug };
  return context.kind === 'new-chat' ? { chat: undefined } : undefined;
}

/**
 * Os chats entre as janelas da seção: quais estão abertos, como abrir um (no lugar das boas-vindas
 * ou de uma janela que não está criando nada) e, para a janela que mostra um chat, o que ela precisa.
 */
export function useChatTiles(
  tiles: Tiles,
  movesOf?: (id: string) => Moves,
): {
  readonly opened: readonly (string | undefined)[];
  readonly open: (id?: string) => void;
  readonly tileOf: (tile: Tile) => ChatTile | undefined;
} {
  return {
    opened: tiles.columns.flat().flatMap((tile) => {
      const shown = chatOf(tile.context);
      return shown ? [shown.chat] : [];
    }),
    open: (id) => tiles.open(id === undefined ? { kind: 'new-chat' } : { kind: 'chat', slug: id }),
    tileOf: (tile) => {
      const shown = chatOf(tile.context);
      if (!shown) return;
      return {
        chat: shown.chat,
        close: () => tiles.close(tile.id),
        toggleMaximize: () => tiles.toggleMaximize(tile.id),
        maximized: tiles.maximized === tile.id,
        moves: movesOf?.(tile.id),
        opened: (created) => tiles.show(tile.id, { kind: 'chat', slug: created }),
      };
    },
  };
}
