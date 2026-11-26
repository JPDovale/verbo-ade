import { useCallback, useEffect, useState } from 'react';
import type { connectionsContract } from '../../../../../shared/contracts/connections.contract';
import type { InputOf } from '../../../../../shared/kernel/contract';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Connection } from '../../../../../shared/schemas/connection.schema';

export type NewConnection = InputOf<typeof connectionsContract.add>;

type ConnectionsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly connections: readonly Connection[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Connections {
  readonly state: ConnectionsState;
  /** Registra a conta; devolve o erro, se não deu. */
  readonly add: (connection: NewConnection) => Promise<AppError | undefined>;
  readonly remove: (id: string) => Promise<AppError | undefined>;
}

/** As contas dos harnesses (Claude Code, Codex) desta máquina: listar, adicionar e remover. */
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
  const after = (result: { readonly ok: boolean; readonly error?: AppError }) =>
    reload().then(() => (result.ok ? undefined : result.error));
  return {
    state,
    add: (connection) => window.imago.connections.add(connection).then(after),
    remove: (id) => window.imago.connections.remove({ id }).then(after),
  };
}
