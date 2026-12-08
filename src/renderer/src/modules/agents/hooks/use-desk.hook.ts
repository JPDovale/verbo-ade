import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { useTiles, type Context, type Tiles } from './use-tiles.hook';

/** A mesa de trabalho: as janelas. */
export interface Desk {
  readonly tiles: Tiles;
  /** Um projeto foi fechado: saem as janelas dele (as pastas dele, a raiz e os sandboxes). */
  readonly leave: (root: string, sandboxes: readonly Sandbox[]) => void;
}

/** Se a janela mostra algo do projeto fechado: as pastas dele, a raiz ou um sandbox dele. */
function belongsTo(root: string, sandboxes: readonly Sandbox[]): (context: Context) => boolean {
  const folders = new Set([root, ...sandboxes.map((sandbox) => sandbox.path)]);
  const slugs = new Set([root, ...sandboxes.map((sandbox) => sandbox.id)]);
  return (context) => {
    if ('project' in context) return context.project !== undefined && folders.has(context.project);
    return 'slug' in context && slugs.has(context.slug);
  };
}

/** A mesa de quem usa o app, que continua como estava quando se vai às Configurações e se volta. */
export function useDesk(): Desk {
  const tiles = useTiles();
  return {
    tiles,
    leave: (root, sandboxes) => tiles.discard(belongsTo(root, sandboxes)),
  };
}
