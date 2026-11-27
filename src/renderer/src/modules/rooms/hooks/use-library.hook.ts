import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Room } from '../../../../../shared/schemas/room.schema';

type RoomsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly rooms: readonly Room[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: RoomsState;
  /** Grava uma sala nova e relê a lista: o erro, se não deu. */
  readonly create: (room: Room) => Promise<AppError | undefined>;
  /** Apaga uma sala e relê a lista. */
  readonly remove: (slug: string) => Promise<void>;
}

/** As salas da pasta de configuração (`~/.verbo-ade/rooms`): listar, criar e apagar. */
export function useLibrary(): Library {
  const [state, setState] = useState<RoomsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.rooms
        .list({})
        .then((listed) =>
          setState(
            listed.ok
              ? { status: 'ready', rooms: listed.value.rooms }
              : { status: 'failed', error: listed.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return {
    state,
    create: async (room) => {
      const saved = await window.verbo.rooms.save(room);
      if (saved.ok) await reload();
      return saved.ok ? undefined : saved.error;
    },
    remove: (slug) => window.verbo.rooms.remove({ slug }).then(reload),
  };
}
