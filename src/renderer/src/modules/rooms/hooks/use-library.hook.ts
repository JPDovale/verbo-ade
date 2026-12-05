import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { Revision } from '../../projects/hooks/use-revision.hook';

type RoomsState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly rooms: readonly Room[];
      /** A revisão do arquivo de cada sala na lista: o salvar a devolve. */
      readonly revisions: Readonly<Record<string, string>>;
    }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: RoomsState;
  /** Grava uma sala nova e relê a lista: o erro, se não deu. */
  readonly create: (room: Room) => Promise<AppError | undefined>;
  /** Apaga uma sala e relê a lista. */
  readonly remove: (slug: string) => Promise<void>;
}

/**
 * As salas da pasta de configuração (`~/.verbo-ade/rooms`) ou, com um projeto (a raiz dele), as da
 * `.verbo/rooms` dele: listar, criar e apagar. Trocar de projeto relê a lista, e uma mudança
 * anunciada pela revisão também.
 */
export function useLibrary(project?: string, revision?: Revision): Library {
  const [state, setState] = useState<RoomsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.rooms
        .list(project === undefined ? {} : { project })
        .then((listed) =>
          setState(
            listed.ok
              ? { status: 'ready', rooms: listed.value.rooms, revisions: listed.value.revisions }
              : { status: 'failed', error: listed.error },
          ),
        ),
    [project],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  const changes = revision?.count ?? 0;
  useEffect(() => {
    if (changes > 0) void reload();
  }, [reload, changes]);
  return {
    state,
    create: async (room) => {
      // A revisão da lista: se outro mudou o arquivo depois dela, o salvar recusa em vez de apagar.
      const known = state.status === 'ready' ? state.revisions[room.slug] : undefined;
      const saved = await window.verbo.rooms.save({
        ...room,
        ...(project === undefined ? {} : { project }),
        ...(known === undefined ? {} : { revision: known }),
      });
      if (saved.ok) {
        await reload();
        revision?.changed();
      }
      return saved.ok ? undefined : saved.error;
    },
    remove: (slug) =>
      window.verbo.rooms
        .remove(project === undefined ? { slug } : { slug, project })
        .then(reload)
        .then(() => revision?.changed()),
  };
}
