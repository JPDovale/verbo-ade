import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Connection } from '../../../../../shared/schemas/connection.schema';

type ConnectionsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly connections: readonly Connection[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Connections {
  readonly state: ConnectionsState;
  readonly reload: () => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
}

/** As contas dos harnesses (Claude Code, Codex) desta máquina: listar e remover. */
export function useConnections(): Connections {
  const [state, setState] = useState<ConnectionsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.imago.connections
        .list({})
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', connections: result.value.connections }
              : { status: 'failed', error: result.error },
          ),
        ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return {
    state,
    reload,
    remove: (id) => window.imago.connections.remove({ id }).then(reload),
  };
}
