import { useCallback, useEffect, useState } from 'react';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';

type AgentsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly agents: readonly Agent[] }
  | { readonly status: 'failed'; readonly error: AppError };

export interface Library {
  readonly state: AgentsState;
  /** Grava um agente novo e relê a lista: o erro, se não deu. */
  readonly create: (agent: Agent) => Promise<AppError | undefined>;
}

/** Os agentes da pasta de configuração (`~/.verbo-ade/agents`): listar e criar. */
export function useLibrary(): Library {
  const [state, setState] = useState<AgentsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.agents
        .list({})
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', agents: result.value.agents }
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
    create: async (agent) => {
      const saved = await window.verbo.agents.save(agent);
      if (saved.ok) await reload();
      return saved.ok ? undefined : saved.error;
    },
  };
}
