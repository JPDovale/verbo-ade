import { useEffect, useRef } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';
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

const LOADING: RoomsState = { status: 'loading' };

/**
 * As salas de um lugar no store dos recursos: uma leitura para todos que as mostram, e outra quando
 * alguém grava, apaga ou a revisão anuncia uma mudança. Sem o servidor, fica o que já se tinha, ou
 * o esboço: relidas quando a conexão volta.
 */
function listOf(project: string | undefined): Resource<RoomsState> {
  return {
    load: async (current) => {
      const listed = await window.verbo.rooms.list(project === undefined ? {} : { project });
      if (listed.ok)
        return { status: 'ready', rooms: listed.value.rooms, revisions: listed.value.revisions };
      if (listed.error.code === 'server-offline') return current ?? LOADING;
      return { status: 'failed', error: listed.error };
    },
    watch: [],
  };
}

/**
 * As salas da pasta de configuração (`~/.verbo-ade/rooms`) ou, com um projeto (a raiz dele), as da
 * `.verbo/rooms` dele: listar, criar e apagar. Trocar de projeto relê a lista, e uma mudança
 * anunciada pela revisão também. A lista é dividida no store dos recursos: quem a mostra ao mesmo
 * tempo faz uma leitura só.
 */
export function useLibrary(project?: string, revision?: Revision): Library {
  const key = `rooms/list/${project ?? ''}`;
  const { values, reload: reloadKey } = useResources([key], () => listOf(project));
  const state = values.get(key) ?? LOADING;
  const reload = (): Promise<void> => reloadKey(key);
  // Relida quando a revisão anuncia uma mudança depois de montar; a lista de antes está no store.
  const changes = revision?.count ?? 0;
  const seen = useRef(changes);
  useEffect(() => {
    if (seen.current !== changes) void reloadKey(key);
    seen.current = changes;
  }, [reloadKey, key, changes]);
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
