import { useCallback } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

type ConnectionsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly connections: readonly Connection[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Connections {
  readonly state: ConnectionsState;
  readonly reload: () => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
}

/** A chave do recurso no store. */
const KEY = 'connections/list';

const LOADING: ConnectionsState = { status: 'loading' };

/**
 * A lista das contas. Sem o servidor (ainda subindo, ou voltando de um reinício), fica o que já se
 * tinha, ou o esboço: a lista é relida quando a conexão volta.
 */
const RESOURCE: Resource<ConnectionsState> = {
  load: async (current) => {
    const listed = await window.verbo.connections.list({});
    if (listed.ok) return { status: 'ready', connections: listed.value.connections };
    if (listed.error.code === 'server-offline') return current ?? LOADING;
    return { status: 'failed', error: listed.error };
  },
  watch: [],
};

/**
 * As contas dos harnesses (Claude Code, Codex) desta máquina: listar e remover. A lista é dividida
 * por quem a mostra e relida quando a conexão com o servidor volta.
 */
export function useConnections(): Connections {
  const { values, reload: again } = useResources([KEY], () => RESOURCE);
  const state = values.get(KEY) ?? LOADING;
  const reload = useCallback(() => again(KEY), [again]);
  return {
    state,
    reload,
    remove: (id) => window.verbo.connections.remove({ id }).then(reload),
  };
}
