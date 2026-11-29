import { useTiles, type Tiles } from './use-tiles.hook';

/** A mesa de trabalho: as janelas. */
export interface Desk {
  readonly tiles: Tiles;
}

/** A mesa de quem usa o app, que continua como estava quando se vai às Configurações e se volta. */
export function useDesk(): Desk {
  return { tiles: useTiles() };
}
