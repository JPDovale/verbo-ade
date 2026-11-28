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
  /** Grava um agente que já existe, com os scripts dos evals dele, e relê a lista: o erro, se não deu. */
  readonly save: (agent: Agent, scripts: Record<string, string>) => Promise<AppError | undefined>;
}

/**
 * Os agentes da pasta de configuração (`~/.verbo-ade/agents`) ou, com um projeto (a raiz dele), os da
 * `.verbo/agents` dele: listar, criar e gravar (com os scripts dos evals). Trocar de projeto relê a
 * lista.
 */
export function useLibrary(project?: string): Library {
  const [state, setState] = useState<AgentsState>({ status: 'loading' });
  const reload = useCallback(
    () =>
      window.verbo.agents
        .list(project === undefined ? {} : { project })
        .then((result) =>
          setState(
            result.ok
              ? { status: 'ready', agents: result.value.agents }
              : { status: 'failed', error: result.error },
          ),
        ),
    [project],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  const write = async (
    agent: Agent,
    scripts?: Record<string, string>,
  ): Promise<AppError | undefined> => {
    const extra = { ...(project === undefined ? {} : { project }), ...(scripts && { scripts }) };
    const saved = await window.verbo.agents.save({ ...agent, ...extra });
    if (saved.ok) await reload();
    return saved.ok ? undefined : saved.error;
  };
  return {
    state,
    create: (agent) => write(agent),
    save: (agent, scripts) => write(agent, scripts),
  };
}
